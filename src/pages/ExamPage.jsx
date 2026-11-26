import React, { useState, useEffect } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import MathText from '../components/MathText';
import { getPaperOptionsForSubject, buildKnecExamPrompt } from '../utils/knecExamEngine';
import {
  getCapsPaperOptionsForSubject,
  buildCapsExamPrompt,
} from '../utils/capsExamEngine';
import './ExamPage.css';

const GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
const DEFAULT_MODELS = ['gemini-2.5-flash'];
const GROQ_API_KEY = (
  import.meta.env.VITE_GROQ_API_KEY ||
  import.meta.env.GROQ_API_KEY ||
  ''
).trim();
const GROQ_MODEL = (
  import.meta.env.VITE_GROQ_MODEL ||
  import.meta.env.GROQ_MODEL ||
  'llama-3.3-70b-versatile'
).trim();

export function getGeminiModels() {
  const raw = (import.meta.env.VITE_GEMINI_MODELS || import.meta.env.GEMINI_MODELS || '').trim();
  if (!raw) return DEFAULT_MODELS;

  const parsed = raw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return parsed.length > 0 ? parsed : DEFAULT_MODELS;
}

function parseJsonResponse(rawText = '') {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const startIdx = cleaned.indexOf('{');
  if (startIdx > 0) {
    cleaned = cleaned.slice(startIdx);
  }
  return JSON.parse(cleaned);
}

async function callGroqJson(prompt) {
  const groqUrl = 'https://api.groq.com/openai/v1/chat/completions';

  const res = await fetch(groqUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        {
          role: 'system',
          content: 'You are a helpful examiner that always responds with valid JSON only.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`[groq/${GROQ_MODEL}] HTTP ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content || '';
  return { parsed: parseJsonResponse(text), model: `groq/${GROQ_MODEL}` };
}

export async function callGeminiJson(prompt) {
  const errors = [];
  let hitBusyStatus = false;

  if (GEMINI_API_KEY) {
    const models = getGeminiModels();

    for (const model of models) {
      const cleanModel = String(model || '')
        .replace(/^models\//i, '')
        .trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${GEMINI_API_KEY}`;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.7,
                responseMimeType: 'application/json',
              },
            }),
          });

          if (!res.ok) {
            const errText = await res.text();
            errors.push(`[gemini/${cleanModel}] HTTP ${res.status}: ${errText}`);

            if (res.status === 404) {
              break;
            }

            if ([429, 500, 502, 503, 504].includes(res.status)) {
              hitBusyStatus = true;
              if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 1200));
                continue;
              }
            }
            break;
          }

          const json = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          return { parsed: parseJsonResponse(text), model: `gemini/${cleanModel}` };
        } catch (err) {
          errors.push(`[gemini/${cleanModel}] ${err.message}`);
          break;
        }
      }
    }
  } else {
    errors.push('VITE_GEMINI_API_KEY is missing');
  }

  if (GROQ_API_KEY) {
    try {
      return await callGroqJson(prompt);
    } catch (groqErr) {
      errors.push(groqErr.message);
    }
  }

  const prefix = hitBusyStatus
    ? 'Online AI models are temporarily busy. Please try again.'
    : 'Could not reach any configured AI model.';

  throw new Error(`${prefix} (${errors.join(' | ')})`);
}

function slugify(value = '') {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function resolveCountry(rawCountry, rawCurriculum) {
  const c = String(rawCountry || '').trim().toLowerCase();
  const curr = String(rawCurriculum || '').trim().toLowerCase();
  if (c === 'south africa' || c === 's.a' || c === 'za' || curr === 'caps') {
    return 'South Africa';
  }
  return 'Kenya';
}

function normalizeExamSections(rawData = {}) {
  let data = rawData;
  for (const wrapper of ['exam', 'paper', 'exam_paper', 'data', 'result']) {
    if (
      data[wrapper] &&
      typeof data[wrapper] === 'object' &&
      !data.section_a &&
      !data.section_1
    ) {
      data = data[wrapper];
    }
  }

  const secAKeys = [
    'section_a',
    'sectionA',
    'section_1',
    'section1',
    'Section I',
    'Section A',
    'mcq',
    'multiple_choice',
  ];
  const secBKeys = [
    'section_b',
    'sectionB',
    'section_2',
    'section2',
    'Section II',
    'Section B',
    'structured',
    'structured_questions',
  ];

  const section_a = secAKeys.map((k) => data[k]).find(Array.isArray) || [];
  const section_b = secBKeys.map((k) => data[k]).find(Array.isArray) || [];

  return { ...data, section_a, section_b };
}

export default function ExamPage({ user = null, selectedGrade = 'Grade 10' }) {
  const [profileCountry, setProfileCountry] = useState(() =>
    resolveCountry(user?.country, user?.curriculum)
  );

  useEffect(() => {
    if (user?.country || user?.curriculum) {
      setProfileCountry(resolveCountry(user?.country, user?.curriculum));
      return;
    }

    let cancelled = false;
    const syncFromFirestore = async () => {
      try {
        const saved = localStorage.getItem('learnmate_user');
        if (saved && !cancelled) {
          const parsed = JSON.parse(saved);
          if (parsed?.country || parsed?.curriculum) {
            setProfileCountry(resolveCountry(parsed.country, parsed.curriculum));
          }
        }
      } catch {
        // Ignore storage parse error
      }

      if (auth.currentUser?.uid) {
        try {
          const uSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
          if (!cancelled && uSnap.exists()) {
            const uData = uSnap.data();
            setProfileCountry(resolveCountry(uData.country, uData.curriculum));
          }
        } catch {
          // Ignore
        }
      }
    };

    syncFromFirestore();
    return () => {
      cancelled = true;
    };
  }, [user?.country, user?.curriculum]);

  const isSouthAfrica = profileCountry === 'South Africa';
  const curriculumLabel = isSouthAfrica ? 'CAPS' : 'KICD / CBC';
  const collectionRoot = isSouthAfrica ? 'caps_curriculum' : 'kicd_curriculum';

  const [curriculumSubjects, setCurriculumSubjects] = useState([]);
  const [loadingCurriculum, setLoadingCurriculum] = useState(false);

  const [examMode, setExamMode] = useState('CAT');
  const [paperCode, setPaperCode] = useState('Paper 1');
  const [activeSubject, setActiveSubject] = useState('');
  const [selectedStrand, setSelectedStrand] = useState('');
  const [selectedSubstrand, setSelectedSubstrand] = useState('');

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [paper, setPaper] = useState(null);
  const [activeSection, setActiveSection] = useState('A');

  const [qIndex, setQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [sectionAScore, setSectionAScore] = useState(0);

  const [bIndex, setBIndex] = useState(0);
  const [essayInput, setEssayInput] = useState('');
  const [gradingLoading, setGradingLoading] = useState(false);
  const [essayResult, setEssayResult] = useState(null);
  const [sectionBScore, setSectionBScore] = useState(0);

  const [examFinished, setExamFinished] = useState(false);
  const [submittingResult, setSubmittingResult] = useState(false);
  const [submissionReceipt, setSubmissionReceipt] = useState(null);

  const paperOptions = isSouthAfrica
    ? getCapsPaperOptionsForSubject(activeSubject, selectedGrade)
    : getPaperOptionsForSubject(activeSubject);

  const selectedPaperOption =
    paperOptions.find((p) => p.id === paperCode) || paperOptions[0];

  useEffect(() => {
    const validIds = paperOptions.map((o) => o.id);
    if (validIds.length > 0 && !validIds.includes(paperCode)) {
      setPaperCode(validIds[0]);
    }
  }, [isSouthAfrica, activeSubject, selectedGrade]);

  useEffect(() => {
    let cancelled = false;

    const loadCurriculum = async () => {
      setLoadingCurriculum(true);
      setErrorMsg('');
      setPaper(null);
      setExamFinished(false);
      setSubmissionReceipt(null);

      try {
        const gradeId = slugify(selectedGrade) || 'grade_10';
        const snap = await getDocs(collection(db, collectionRoot, gradeId, 'subjects'));
        if (cancelled) return;

        const subjects = snap.docs.map((d) => {
          const item = d.data();
          const strands = Array.isArray(item.strands) ? item.strands : [];
          return {
            id: d.id,
            grade: item.grade || selectedGrade,
            subject: item.subject,
            icon: item.icon || '📚',
            color: item.color || '#3b82f6',
            strands,
          };
        });

        setCurriculumSubjects(subjects);

        if (subjects.length > 0) {
          const firstSubj = subjects[0];
          const firstStrand = firstSubj.strands?.[0];
          const firstSubstrand = firstStrand?.substrands?.[0] || '';

          setActiveSubject(firstSubj.subject);
          setSelectedStrand(firstStrand?.strand || '');
          setSelectedSubstrand(firstSubstrand);
        } else {
          setActiveSubject('');
          setSelectedStrand('');
          setSelectedSubstrand('');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err.message || `Could not load ${curriculumLabel} curriculum from Firebase.`
          );
        }
      } finally {
        if (!cancelled) setLoadingCurriculum(false);
      }
    };

    loadCurriculum();
    return () => {
      cancelled = true;
    };
  }, [selectedGrade, collectionRoot, curriculumLabel]);

  useEffect(() => {
    if (!generating) return;

    const stages = isSouthAfrica
      ? [
          { threshold: 20, label: '📡 Connecting to CAPS / DBE Online AI Examiner...' },
          { threshold: 45, label: '📚 Mapping CAPS Strand & Topic Outcomes...' },
          { threshold: 72, label: '✍️ Setting CAPS Structured & Short-Answer Items...' },
          { threshold: 92, label: '☁️ Saving Active Exam to Firebase Firestore...' },
        ]
      : [
          { threshold: 20, label: '📡 Connecting to KNEC Online AI Examiner...' },
          { threshold: 45, label: '📚 Mapping KICD Strand & Sub-strand Outcomes...' },
          { threshold: 72, label: '✍️ Setting KNEC Structured & Short-Answer Items...' },
          { threshold: 92, label: '☁️ Saving Active Exam to Firebase Firestore...' },
        ];

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 94) return 94;
        const step = prev < 40 ? 6 : prev < 75 ? 4 : 2;
        const next = Math.min(94, prev + step);
        const currentStage = [...stages].reverse().find((s) => next >= s.threshold);
        if (currentStage) setProgressStage(currentStage.label);
        return next;
      });
    }, 350);

    return () => clearInterval(interval);
  }, [generating, isSouthAfrica]);

  const currentSubjectObj = curriculumSubjects.find((s) => s.subject === activeSubject);
  const availableStrands = currentSubjectObj?.strands || [];
  const currentStrandObj = availableStrands.find((st) => st.strand === selectedStrand);
  const availableSubstrands = currentStrandObj?.substrands || [];

  const handleSubjectChange = (newSubject) => {
    setActiveSubject(newSubject);
    const opts = isSouthAfrica
      ? getCapsPaperOptionsForSubject(newSubject, selectedGrade)
      : getPaperOptionsForSubject(newSubject);
    if (!opts.some((o) => o.id === paperCode)) {
      setPaperCode(opts[0]?.id || 'Paper 1');
    }
    const subjObj = curriculumSubjects.find((s) => s.subject === newSubject);
    const firstStrand = subjObj?.strands?.[0];
    setSelectedStrand(firstStrand?.strand || '');
    setSelectedSubstrand(firstStrand?.substrands?.[0] || '');
  };

  const handleStrandChange = (newStrand) => {
    setSelectedStrand(newStrand);
    const strandObj = availableStrands.find((st) => st.strand === newStrand);
    setSelectedSubstrand(strandObj?.substrands?.[0] || '');
  };

  const handleGeneratePaper = async (e) => {
    e.preventDefault();
    if (!activeSubject || generating) return;

    setGenerating(true);
    setProgress(8);
    setProgressStage(
      isSouthAfrica
        ? '🚀 Initializing South Africa CAPS Exam Setting Engine...'
        : '🚀 Initializing KNEC Exam Setting Engine...'
    );
    setErrorMsg('');
    setPaper(null);
    setExamFinished(false);
    setSubmissionReceipt(null);
    setActiveSection('A');
    setQIndex(0);
    setBIndex(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setSectionAScore(0);
    setSectionBScore(0);
    setEssayInput('');
    setEssayResult(null);

    try {
      const gradeId = slugify(selectedGrade);
      const subjectId = slugify(activeSubject);

      let allTopics = [];
      try {
        const subjSnap = await getDoc(doc(db, collectionRoot, gradeId, 'subjects', subjectId));
        if (subjSnap.exists()) {
          const sData = subjSnap.data();
          allTopics = (sData.strands || []).flatMap((s) => [
            s.strand,
            ...(s.substrands || []),
          ]);
        }
      } catch (topicErr) {
        console.warn('Could not read topic list from Firestore:', topicErr);
      }

      const isCat = examMode.trim().toUpperCase() === 'CAT';
      const targetTotal = isCat ? 30 : selectedPaperOption.marks;
      const chosenStrand =
        selectedStrand.trim() || (isSouthAfrica ? 'All CAPS Strands' : 'All KICD Strands');
      const chosenSubstrand = selectedSubstrand.trim() || chosenStrand;

      const prompt = isSouthAfrica
        ? buildCapsExamPrompt({
            selectedGrade,
            activeSubject,
            examMode,
            paperCode,
            chosenStrand,
            chosenSubstrand,
            allTopics,
          })
        : buildKnecExamPrompt({
            selectedGrade,
            activeSubject,
            examMode,
            paperCode,
            chosenStrand,
            chosenSubstrand,
            allTopics,
          });

      const { parsed, model } = await callGeminiJson(prompt);
      const normalized = normalizeExamSections(parsed);

      if (!normalized.section_a.length || !normalized.section_b.length) {
        throw new Error('AI output did not contain valid section_a and section_b lists.');
      }

      const examId = `exam_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const computedTotal =
        normalized.section_a.reduce((acc, q) => acc + (Number(q.marks) || 0), 0) +
        normalized.section_b.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);

      const paperData = {
        ...normalized,
        paper_info: {
          ...(normalized.paper_info || {}),
          exam_id: examId,
          country: profileCountry,
          curriculum: isSouthAfrica ? 'CAPS' : 'CBC',
          council: isSouthAfrica
            ? 'DEPARTMENT OF BASIC EDUCATION (DBE) • CAPS / NSC'
            : 'KENYA NATIONAL EXAMINATIONS COUNCIL (KNEC)',
          assessment_title:
            normalized.paper_info?.assessment_title ||
            (isCat
              ? isSouthAfrica
                ? 'CAPS CONTROL TEST / CAT'
                : 'CONTINUOUS ASSESSMENT TEST (CAT)'
              : `${paperCode.toUpperCase()} EXAMINATION`),
          tier: isSouthAfrica
            ? `SOUTH AFRICA CAPS (${selectedGrade})`
            : `KICD SENIOR SCHOOL / KCBE (${selectedGrade})`,
          paper: paperCode,
          duration: isCat ? '45 Minutes' : selectedPaperOption.duration,
          grade: selectedGrade,
          subject: activeSubject,
          exam_type: examMode,
          strand: chosenStrand,
          substrand: chosenSubstrand,
          total_marks: computedTotal > 0 ? computedTotal : targetTotal,
          source: `online-ai (${model})`,
        },
      };

      await setDoc(doc(db, 'active_exams', examId), {
        ...paperData,
        userId: auth.currentUser?.uid || null,
        created_at: serverTimestamp(),
      });

      setProgress(100);
      setProgressStage('✅ 100% Ready! Launching Examination Paper...');
      setTimeout(() => {
        setPaper(paperData);
        setGenerating(false);
      }, 450);
    } catch (err) {
      setGenerating(false);
      setProgress(0);
      setErrorMsg(err.message || 'Could not generate exam paper.');
    }
  };

  const handleDownloadPdf = () => {
    window.print();
  };

  const sectionAQuestions = paper?.section_a || [];
  const sectionBQuestions = paper?.section_b || [];
  const currentAQ = sectionAQuestions[qIndex];
  const currentBQ = sectionBQuestions[bIndex];

  const totalEarnedMarks = sectionAScore + sectionBScore;
  const totalPossibleMarks =
    paper?.paper_info?.total_marks || (examMode === 'CAT' ? 30 : selectedPaperOption.marks);

  const handleChooseOption = (opt) => {
    if (isAnswered || !currentAQ) return;
    setSelectedOption(opt);
    setIsAnswered(true);
    if (opt === currentAQ.answer) {
      setSectionAScore((prev) => prev + (currentAQ.marks || 2));
    }
  };

  const handleNextSectionA = () => {
    if (qIndex + 1 < sectionAQuestions.length) {
      setQIndex((prev) => prev + 1);
      setSelectedOption(null);
      setIsAnswered(false);
    } else if (sectionBQuestions.length > 0) {
      setActiveSection('B');
      setBIndex(0);
      setEssayInput('');
      setEssayResult(null);
    } else {
      finishAndSubmitExam(sectionAScore, sectionBScore);
    }
  };

  const handleSubmitEssay = async () => {
    if (!essayInput.trim() || !currentBQ || gradingLoading) return;
    setGradingLoading(true);
    setErrorMsg('');

    try {
      const examinerRole = isSouthAfrica
        ? 'South African CAPS / NSC examiner'
        : 'KNEC examiner';

      const evalPrompt = `
You are a ${examinerRole} grading a student's structured response.

Question:
${currentBQ.description}

Marking Scheme:
${currentBQ.marking_scheme || 'Evaluate accuracy, method/working, terminology, and completeness.'}

Student Response:
${essayInput}

Maximum Marks: ${currentBQ.marks || 10}

Respond ONLY with valid JSON:
{
  "awarded_marks": <integer between 0 and ${currentBQ.marks || 10}>,
  "max_marks": ${currentBQ.marks || 10},
  "feedback": "Clear examiner feedback in Markdown explaining marks awarded and areas to improve."
}
`;

      const { parsed } = await callGeminiJson(evalPrompt);
      const maxMarks = currentBQ.marks || 10;
      const awarded = Math.max(0, Math.min(maxMarks, Number(parsed.awarded_marks) || 0));
      const resultPayload = {
        awarded_marks: awarded,
        max_marks: maxMarks,
        feedback: parsed.feedback || '',
      };

      setEssayResult(resultPayload);
      setSectionBScore((prev) => prev + awarded);
    } catch (err) {
      setErrorMsg(err.message || 'Could not evaluate response via online AI.');
    } finally {
      setGradingLoading(false);
    }
  };

  const handleNextSectionB = () => {
    if (bIndex + 1 < sectionBQuestions.length) {
      setBIndex((prev) => prev + 1);
      setEssayInput('');
      setEssayResult(null);
    } else {
      finishAndSubmitExam(sectionAScore, sectionBScore);
    }
  };

  const finishAndSubmitExam = async (finalSecA = sectionAScore, finalSecB = sectionBScore) => {
    const finalScore = finalSecA + finalSecB;
    setExamFinished(true);
    setSubmittingResult(true);

    const examId = paper?.paper_info?.exam_id || `exam_${Date.now()}`;
    const percentage =
      totalPossibleMarks > 0 ? Math.round((finalScore / totalPossibleMarks) * 1000) / 10 : 0;
    const xpEarned = Math.max(10, finalScore * 3);

    try {
      await addDoc(collection(db, 'exam_results'), {
        userId: auth.currentUser?.uid || null,
        exam_id: examId,
        country: profileCountry,
        curriculum: isSouthAfrica ? 'CAPS' : 'CBC',
        grade: selectedGrade,
        subject: activeSubject,
        paper: paperCode,
        exam_type: examMode,
        strand: selectedStrand,
        substrand: selectedSubstrand,
        score: finalScore,
        total_marks: totalPossibleMarks,
        percentage,
        xp_earned: xpEarned,
        submitted_at: serverTimestamp(),
      });

      let tempDeleted = false;
      if (paper?.paper_info?.exam_id) {
        await deleteDoc(doc(db, 'active_exams', paper.paper_info.exam_id));
        tempDeleted = true;
      }

      setSubmissionReceipt({
        status: 'recorded',
        exam_id: examId,
        percentage,
        xp_earned: xpEarned,
        temp_json_deleted: tempDeleted,
      });
    } catch (e) {
      console.error('Could not record exam submission in Firestore:', e);
    } finally {
      setSubmittingResult(false);
    }
  };

  const resetToSetupForm = () => {
    setPaper(null);
    setExamFinished(false);
    setSubmissionReceipt(null);
    setProgress(0);
    setErrorMsg('');
  };

  return (
    <div className="exam-arena-wrapper">
      {errorMsg && (
        <div className="alert alert-danger rounded-4 shadow-sm mb-4 d-flex justify-content-between align-items-center no-print">
          <span>⚠️ {errorMsg}</span>
          <button
            type="button"
            className="btn-close"
            onClick={() => setErrorMsg('')}
            aria-label="Close"
          />
        </div>
      )}

      {/* ==================== 1. SETUP FORM & PROGRESS BAR ==================== */}
      {!paper && (
        <div className="exam-hero-card p-4 p-md-5 rounded-4 text-white mb-4 no-print">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <span
              className="badge rounded-pill px-3 py-1 fw-bold text-dark"
              style={{ background: 'linear-gradient(90deg, #facc15, #fb923c)' }}
            >
              {isSouthAfrica
                ? '🇿🇦 SOUTH AFRICA CAPS / DBE EXAMINATION ENGINE'
                : '🇰🇪 KNEC / KICD EXAMINATION ENGINE'}
            </span>
            <span className="badge bg-info text-dark rounded-pill px-3 py-1 fw-bold">
              {selectedGrade}
            </span>
          </div>

          <h2 className="fw-bold mb-1" style={{ color: '#38bdf8' }}>
            Configure Your Assessment Paper
          </h2>
          <p className="text-light opacity-75 mb-3">
            {isSouthAfrica
              ? 'Set your exam using South Africa CAPS assessment structure: choose format, subject, paper architecture, strand, and topic, then click Generate Exam.'
              : 'Set your exam using KNEC assessment structure: choose format, subject, paper architecture, strand, and sub-strand, then click Generate Exam.'}
          </p>

          <div className="gold-divider mb-4" />

          <form onSubmit={handleGeneratePaper}>
            <div className="mb-4">
              <label className="form-label fw-bold text-warning small text-uppercase">
                1. Choose Assessment Format
              </label>
              <div className="row g-3">
                {[
                  {
                    id: 'CAT',
                    title: isSouthAfrica
                      ? '📝 CAPS Control Test / CAT'
                      : '📝 Continuous Assessment Test (CAT)',
                    marks: '30 Marks',
                    desc: isSouthAfrica
                      ? 'Structured by subject family on your selected topic'
                      : 'Structured by subject family on your selected sub-strand',
                  },
                  {
                    id: 'FULL EXAM',
                    title: isSouthAfrica
                      ? '🏆 Full CAPS Examination Paper'
                      : '🏆 Full KNEC Examination Paper',
                    marks: `${selectedPaperOption.marks} Marks`,
                    desc: selectedPaperOption.desc,
                  },
                ].map((item) => (
                  <div className="col-md-6" key={item.id}>
                    <div
                      onClick={() => !generating && setExamMode(item.id)}
                      className={`mode-pill-card p-3 rounded-4 h-100 ${
                        examMode === item.id ? 'active' : ''
                      }`}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="fw-bold fs-6 text-white">{item.title}</span>
                        <span className="badge bg-warning text-dark fw-bold">{item.marks}</span>
                      </div>
                      <small className="text-light opacity-75">{item.desc}</small>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="row g-3 mb-4">
              <div className="col-md-5">
                <label className="form-label fw-bold text-info small text-uppercase">
                  2. Select Subject ({selectedGrade})
                </label>
                <select
                  className="form-select form-select-lg rounded-4 fw-bold bg-dark text-white border-info"
                  value={activeSubject}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  disabled={loadingCurriculum || generating}
                >
                  {curriculumSubjects.map((item) => (
                    <option key={item.subject} value={item.subject}>
                      {item.icon} {item.subject}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-7">
                <label className="form-label fw-bold text-info small text-uppercase">
                  3. {isSouthAfrica ? 'CAPS Paper Architecture' : 'KNEC Paper Architecture'} (
                  {selectedPaperOption.duration})
                </label>
                <select
                  className="form-select form-select-lg rounded-4 fw-semibold bg-dark text-white border-info"
                  value={paperCode}
                  onChange={(e) => setPaperCode(e.target.value)}
                  disabled={loadingCurriculum || generating}
                >
                  {paperOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.marks}M • {p.duration})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mb-4">
              <label className="form-label fw-bold text-info small text-uppercase">
                4. {isSouthAfrica ? 'Select CAPS Strand / Content Area' : 'Select Curriculum Strand'}
              </label>
              <select
                className="form-select form-select-lg rounded-4 fw-semibold bg-dark text-white border-info"
                value={selectedStrand}
                onChange={(e) => handleStrandChange(e.target.value)}
                disabled={loadingCurriculum || generating || availableStrands.length === 0}
              >
                {availableStrands.map((st, idx) => (
                  <option key={idx} value={st.strand}>
                    {st.strand}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-4">
              <label className="form-label fw-bold text-warning small text-uppercase d-block mb-2">
                5.{' '}
                {isSouthAfrica
                  ? 'Choose Target Topic / Subtopic (Radio Selection)'
                  : 'Choose Target Sub-Strand (Radio Selection)'}
              </label>

              {loadingCurriculum ? (
                <div className="text-light opacity-75 py-2">
                  Loading {curriculumLabel} topics...
                </div>
              ) : (
                <div className="d-grid gap-2">
                  {availableSubstrands.map((sub, idx) => {
                    const checked = selectedSubstrand === sub;
                    const radioId = `substrand-radio-${idx}`;
                    return (
                      <label
                        key={idx}
                        htmlFor={radioId}
                        className={`substrand-radio-card p-3 rounded-4 d-flex align-items-center gap-3 mb-0 ${
                          checked ? 'selected' : ''
                        }`}
                      >
                        <input
                          id={radioId}
                          type="radio"
                          name="curriculum_substrand"
                          className="form-check-input mt-0"
                          style={{ width: '1.25rem', height: '1.25rem', accentColor: '#ec4899' }}
                          checked={checked}
                          onChange={() => setSelectedSubstrand(sub)}
                          disabled={generating}
                        />
                        <span className="fw-semibold text-white">{sub}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {generating ? (
              <div
                className="p-4 rounded-4 mt-3"
                style={{
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '2px solid #38bdf8',
                }}
              >
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="fw-bold text-info">{progressStage}</span>
                  <span className="badge bg-warning text-dark fs-6 fw-bold">{progress}%</span>
                </div>
                <div
                  className="progress rounded-pill"
                  style={{ height: '22px', backgroundColor: 'rgba(255,255,255,0.12)' }}
                >
                  <div
                    className="progress-bar progress-bar-striped progress-bar-animated fw-bold text-dark"
                    role="progressbar"
                    style={{
                      width: `${progress}%`,
                      background: 'linear-gradient(90deg, #facc15 0%, #ec4899 50%, #38bdf8 100%)',
                      transition: 'width 0.35s ease',
                    }}
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    {progress}%
                  </div>
                </div>
              </div>
            ) : (
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pt-2">
                <small className="text-light opacity-75">
                  ☁️ Active papers are stored temporarily in Firestore during your attempt and recorded in your results on submission.
                </small>
                <button
                  type="submit"
                  className="btn btn-lg rounded-pill px-5 py-3 fw-bold fs-5 text-dark shadow-lg"
                  disabled={!activeSubject || loadingCurriculum}
                  style={{
                    background: 'linear-gradient(90deg, #facc15 0%, #38bdf8 100%)',
                    border: '2px solid #fff',
                  }}
                >
                  ⚡ Generate {examMode} ({paperCode})
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* ==================== 2. ACTIVE EXAM PAPER VIEW ==================== */}
      {paper && (
        <>
          <div className="knec-pdf-sheet">
            <div className="knec-header-box">
              <div className="knec-header-top">
                <div style={{ fontWeight: 700, fontSize: '1.05rem', letterSpacing: '0.5px' }}>
                  {paper?.paper_info?.council ||
                    (isSouthAfrica
                      ? 'DEPARTMENT OF BASIC EDUCATION (DBE) • CAPS / NSC'
                      : 'THE KENYA NATIONAL EXAMINATIONS COUNCIL')}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.98rem', marginTop: '2px' }}>
                  {paper?.paper_info?.assessment_title || `${examMode} — ${paperCode.toUpperCase()}`}
                </div>
                <div style={{ fontSize: '0.88rem', marginTop: '2px' }}>
                  {paper?.paper_info?.tier ||
                    (isSouthAfrica
                      ? `SOUTH AFRICA CAPS (${selectedGrade})`
                      : `KICD SENIOR SCHOOL (${selectedGrade})`)}
                </div>
              </div>

              <div className="knec-meta-grid">
                <div>
                  <strong>SUBJECT:</strong> {activeSubject}
                </div>
                <div>
                  <strong>PAPER / TYPE:</strong> {paperCode} ({examMode})
                </div>
                <div>
                  <strong>GRADE / LEVEL:</strong> {selectedGrade}
                </div>
                <div>
                  <strong>TIME / TOTAL MARKS:</strong> {paper?.paper_info?.duration || '2 Hours'} —{' '}
                  {totalPossibleMarks} Marks
                </div>
                <div>
                  <strong>{isSouthAfrica ? 'STRAND / AREA:' : 'STRAND:'}</strong>{' '}
                  {paper?.paper_info?.strand || selectedStrand}
                </div>
                <div>
                  <strong>{isSouthAfrica ? 'TOPIC:' : 'SUB-STRAND:'}</strong>{' '}
                  {paper?.paper_info?.substrand || selectedSubstrand}
                </div>
              </div>

              <div className="knec-instructions-box">
                <strong>INSTRUCTIONS TO CANDIDATES:</strong>
                <div>1. Write your Name, Student/Exam Number, and Date before starting.</div>
                <div>2. Answer all questions in Section I and Section II following the mark allocations shown.</div>
                <div>3. Show all working clearly where calculations, steps, or explanations are required.</div>
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontWeight: 700, borderBottom: '1px solid #000', marginBottom: '8px' }}>
                SECTION I ({sectionAQuestions.reduce((a, q) => a + (Number(q.marks) || 0), 0)} MARKS)
              </div>
              {sectionAQuestions.map((q) => (
                <div key={q.number} style={{ marginBottom: '10px', fontSize: '0.95rem' }}>
                  <div>
                    <strong>{q.number}.</strong> {q.question} <strong>[{q.marks} marks]</strong>
                  </div>
                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <div style={{ paddingLeft: '18px', marginTop: '3px' }}>
                      {q.options.map((opt, i) => (
                        <span key={i} style={{ marginRight: '16px' }}>
                          <strong>{['A', 'B', 'C', 'D'][i]}.</strong> {opt}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div>
              <div style={{ fontWeight: 700, borderBottom: '1px solid #000', marginBottom: '8px' }}>
                SECTION II ({sectionBQuestions.reduce((a, q) => a + (Number(q.marks) || 0), 0)} MARKS)
              </div>
              {sectionBQuestions.map((bq) => (
                <div key={bq.number} style={{ marginBottom: '14px', fontSize: '0.95rem' }}>
                  <div>
                    <strong>{bq.number}. {bq.title}</strong> <strong>[{bq.marks} marks]</strong>
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap', marginTop: '4px' }}>{bq.description}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="p-4 rounded-4 mb-4 text-white shadow-lg d-flex flex-wrap justify-content-between align-items-center gap-3 no-print"
            style={{
              background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%)',
              border: '2px solid #facc15',
            }}
          >
            <div>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <span
                  className="badge rounded-pill px-3 py-1 fw-bold text-dark"
                  style={{ backgroundColor: '#facc15' }}
                >
                  {paper?.paper_info?.council ||
                    (isSouthAfrica
                      ? 'DEPARTMENT OF BASIC EDUCATION (DBE) • CAPS / NSC'
                      : 'KENYA NATIONAL EXAMINATIONS COUNCIL')}
                </span>
                <span className="badge bg-warning text-dark rounded-pill fw-bold">{paperCode}</span>
                <span className="badge bg-info text-dark rounded-pill fw-bold">{examMode}</span>
                {paper?.paper_info?.source?.startsWith('online-ai') && (
                  <span className="badge bg-success rounded-pill fw-bold">
                    🌐 {paper.paper_info.source}
                  </span>
                )}
              </div>
              <h3 className="fw-bold font-fun mb-1 text-white">{activeSubject}</h3>
              <div className="small text-warning fw-semibold">
                🎯 {paper?.paper_info?.substrand || selectedSubstrand} •{' '}
                {paper?.paper_info?.duration || selectedPaperOption.duration}
              </div>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2">
              {!examFinished && (
                <div className="btn-group bg-dark bg-opacity-50 p-1 rounded-pill border border-secondary">
                  <button
                    onClick={() => setActiveSection('A')}
                    className={`btn btn-sm rounded-pill px-3 fw-bold ${
                      activeSection === 'A' ? 'btn-warning text-dark' : 'text-white border-0'
                    }`}
                  >
                    Section I ({sectionAQuestions.length} Qs)
                  </button>
                  <button
                    onClick={() => setActiveSection('B')}
                    className={`btn btn-sm rounded-pill px-3 fw-bold ${
                      activeSection === 'B' ? 'btn-warning text-dark' : 'text-white border-0'
                    }`}
                  >
                    Section II ({sectionBQuestions.length} Structured)
                  </button>
                </div>
              )}

              <div className="text-center px-3 py-1 rounded-3 bg-dark bg-opacity-50 border border-secondary">
                <small className="d-block text-success fw-bold" style={{ fontSize: '0.7rem' }}>
                  SCORE
                </small>
                <span className="fs-5 fw-bold font-fun text-success">
                  {totalEarnedMarks} / {totalPossibleMarks} ⭐
                </span>
              </div>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="btn btn-sm btn-warning text-dark rounded-pill px-3 fw-bold"
                title="Download examination paper as PDF"
              >
                📄 Download PDF
              </button>

              <button
                type="button"
                onClick={resetToSetupForm}
                className="btn btn-sm btn-outline-light rounded-pill px-3 fw-bold"
              >
                🎛️ Change Topic / Setup
              </button>
            </div>
          </div>

          {examFinished ? (
            <div className="glass-panel p-5 rounded-4 text-center shadow-lg no-print">
              <span className="display-2 d-block mb-3">🏆</span>
              <h2 className="fw-bold font-fun text-dark mb-2">Examination Submitted & Recorded!</h2>
              <p className="fs-4 text-dark mb-3">
                Final Score:{' '}
                <strong>
                  {totalEarnedMarks} / {totalPossibleMarks} Marks
                </strong>{' '}
                (
                {totalPossibleMarks > 0
                  ? Math.round((totalEarnedMarks / totalPossibleMarks) * 100)
                  : 0}
                %)
              </p>

              {submittingResult ? (
                <p className="text-primary fw-bold">
                  ☁️ Recording marks to Firestore & cleaning up active exam document...
                </p>
              ) : submissionReceipt ? (
                <div
                  className="p-3 rounded-4 mx-auto mb-4 text-start"
                  style={{
                    maxWidth: '520px',
                    backgroundColor: '#ecfdf5',
                    border: '2px solid #10b981',
                  }}
                >
                  <div className="fw-bold text-success mb-1">
                    ✅ Saved to Firebase Firestore (`exam_results`)
                  </div>
                  <div className="small text-dark">
                    • <strong>Exam ID:</strong> {submissionReceipt.exam_id}
                    <br />• <strong>XP Earned:</strong> +{submissionReceipt.xp_earned} XP
                    <br />• <strong>Active Exam Doc:</strong>{' '}
                    {submissionReceipt.temp_json_deleted
                      ? 'Deleted from `active_exams` after submission 🧹'
                      : 'Cleaned up'}
                  </div>
                </div>
              ) : null}

              <div className="d-flex flex-wrap justify-content-center gap-3">
                <button
                  onClick={handleDownloadPdf}
                  className="btn btn-outline-dark rounded-pill px-4 py-3 fw-bold"
                >
                  📄 Download PDF Copy
                </button>
                <button
                  onClick={resetToSetupForm}
                  className="btn btn-gradient rounded-pill px-5 py-3 fw-bold fs-5 shadow"
                >
                  📝 Configure Another Exam
                </button>
              </div>
            </div>
          ) : activeSection === 'A' && currentAQ ? (
            <div className="glass-panel p-4 rounded-4 shadow-lg no-print">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <span className="badge bg-primary rounded-pill px-3 py-2 fs-6">
                  SECTION I • Question {currentAQ.number} of {sectionAQuestions.length}
                </span>
                <span className="badge bg-dark text-warning rounded-pill px-3 py-2 fs-6">
                  [{currentAQ.marks || 2} Marks]
                </span>
              </div>

              <div
                className="text-dark mb-4 p-4 rounded-4 bg-white shadow-sm border"
                style={{ fontSize: '1.35rem', lineHeight: '1.5' }}
              >
                <MathText content={currentAQ.question} />
              </div>

              <div className="d-grid gap-3 mb-4">
                {currentAQ.options?.map((opt, idx) => {
                  const letter = ['A', 'B', 'C', 'D'][idx];
                  let cardStyle = 'bg-white text-dark border-secondary';

                  if (isAnswered) {
                    if (opt === currentAQ.answer) {
                      cardStyle = 'bg-success text-white fw-bold shadow border-success';
                    } else if (opt === selectedOption) {
                      cardStyle = 'bg-danger text-white shadow border-danger';
                    }
                  }

                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleChooseOption(opt)}
                      className={`btn ${cardStyle} text-start rounded-4 p-3 shadow-sm d-flex align-items-center gap-3 fs-5 border`}
                      style={{
                        transition: 'all 0.15s ease',
                        cursor: isAnswered ? 'default' : 'pointer',
                      }}
                    >
                      <span className="badge bg-dark rounded-circle p-2 px-3 fw-bold">
                        {letter}
                      </span>
                      <div className="flex-grow-1">
                        <MathText content={opt} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {isAnswered && (
                <div
                  className="p-4 rounded-4 mb-2"
                  style={{ backgroundColor: '#eef2ff', border: '2px solid #818cf8' }}
                >
                  <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                    <h5 className="fw-bold text-indigo mb-0">
                      {selectedOption === currentAQ.answer
                        ? `🎉 Correct! +${currentAQ.marks || 2} Marks`
                        : `❌ Incorrect. Answer: ${currentAQ.answer}`}
                    </h5>
                    <button
                      onClick={handleNextSectionA}
                      className="btn btn-warning rounded-pill fw-bold text-dark px-4 shadow-sm"
                    >
                      {qIndex + 1 < sectionAQuestions.length
                        ? 'Next Question ➡️'
                        : 'Proceed to Section II (Structured) ➡️'}
                    </button>
                  </div>
                  <div className="text-dark fs-6 mt-2">
                    <MathText content={currentAQ.explanation || ''} />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="glass-panel p-4 rounded-4 shadow-lg no-print">
              {currentBQ ? (
                <>
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <span className="badge bg-danger rounded-pill px-3 py-2 fs-6">
                      SECTION II • Structured Question {currentBQ.number} of{' '}
                      {sectionBQuestions.length}
                    </span>
                    <span className="badge bg-dark text-warning rounded-pill px-3 py-2 fs-6">
                      [{currentBQ.marks || 10} Marks]
                    </span>
                  </div>

                  <h4 className="fw-bold text-dark mb-2">{currentBQ.title}</h4>

                  <div className="p-4 rounded-4 bg-white shadow-sm border mb-4 fs-5 text-dark">
                    <MathText content={currentBQ.description} />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-bold text-dark">
                      ✍️ Write your complete working or structured response:
                    </label>
                    <textarea
                      className="form-control rounded-4 p-3 fs-5 shadow-sm"
                      rows={6}
                      placeholder="Show step-by-step working, formulas, and final units..."
                      value={essayInput}
                      onChange={(e) => setEssayInput(e.target.value)}
                      disabled={gradingLoading || Boolean(essayResult)}
                    />
                  </div>

                  {!essayResult ? (
                    <button
                      onClick={handleSubmitEssay}
                      disabled={gradingLoading || !essayInput.trim()}
                      className="btn btn-gradient rounded-pill px-5 py-3 fw-bold fs-5 shadow"
                    >
                      {gradingLoading ? '🤖 AI Examiner Evaluating...' : '📤 Submit Answer'}
                    </button>
                  ) : (
                    <div
                      className="p-4 rounded-4 mt-3"
                      style={{ backgroundColor: '#ecfdf5', border: '2px solid #10b981' }}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                        <h4 className="fw-bold text-success mb-0">
                          🏅 Examiner Score: {essayResult.awarded_marks} / {essayResult.max_marks}{' '}
                          Marks
                        </h4>
                        <button
                          onClick={handleNextSectionB}
                          className="btn btn-dark rounded-pill px-4 py-2 fw-bold"
                        >
                          {bIndex + 1 < sectionBQuestions.length
                            ? 'Next Section II Q ➡️'
                            : '🏆 Submit Full Exam'}
                        </button>
                      </div>
                      <div className="text-dark fs-6 mb-3">
                        <MathText content={essayResult.feedback || ''} />
                      </div>
                      {currentBQ.marking_scheme && (
                        <div className="p-3 rounded-3 bg-white border small text-muted">
                          <strong>Marking Scheme:</strong>{' '}
                          <MathText content={currentBQ.marking_scheme} />
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-4">
                  <p className="text-muted">All sections answered.</p>
                  <button
                    onClick={() => finishAndSubmitExam(sectionAScore, sectionBScore)}
                    className="btn btn-gradient rounded-pill px-4 fw-bold"
                  >
                    🏆 Submit & Record Exam
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}