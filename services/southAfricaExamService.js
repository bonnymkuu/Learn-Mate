// src/services/southAfricaExamService.js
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
import { auth, db } from '../firebase';

const GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const GROQ_API_KEY = (
  import.meta.env.VITE_GROQ_API_KEY ||
  import.meta.env.GROQ_API_KEY ||
  ''
).trim();
const GROQ_MODEL = (
  import.meta.env.VITE_GROQ_MODEL ||
  import.meta.env.VITE_GROQ_MODEL ||
  'llama-3.3-70b-versatile'
).trim();

function slugify(value = '') {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getGeminiModels() {
  const raw = (import.meta.env.VITE_GEMINI_MODELS || import.meta.env.VITE_GEMINI_MODELS || '').trim();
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
  const res = await fetch('[https://api.groq.com/openai/v1/chat/completions](https://api.groq.com/openai/v1/chat/completions)', {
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
          content:
            'You are a senior South African DBE/NSC examiner that always responds with valid JSON only.',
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

async function callAiJson(prompt) {
  const errors = [];
  let hitBusyStatus = false;

  if (GEMINI_API_KEY) {
    const models = getGeminiModels();

    for (const model of models) {
      const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(model)}:generateContent?key=${GEMINI_API_KEY}`;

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
            errors.push(`[gemini/${model}] HTTP ${res.status}: ${errText}`);

            if (res.status === 404 || res.status === 429) {
              if (res.status === 429) hitBusyStatus = true;
              break;
            }

            if ([500, 502, 503, 504].includes(res.status)) {
              hitBusyStatus = true;
              if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 1500));
                continue;
              }
            }
            break;
          }

          const json = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          return { parsed: parseJsonResponse(text), model: `gemini/${model}` };
        } catch (err) {
          errors.push(`[gemini/${model}] ${err.message}`);
          break;
        }
      }
    }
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

  const secAKeys = ['section_a', 'sectionA', 'section_1', 'section1', 'Section A', 'Section I'];
  const secBKeys = ['section_b', 'sectionB', 'section_2', 'section2', 'Section B', 'Section II'];

  const section_a = secAKeys.map((k) => data[k]).find(Array.isArray) || [];
  const section_b = secBKeys.map((k) => data[k]).find(Array.isArray) || [];

  return { ...data, section_a, section_b };
}

export function detectSaPhase(grade = 'Grade 10') {
  const num = Number(String(grade).replace(/\D+/g, ''));
  if (num >= 7 && num <= 9) return 'Senior Phase';
  return 'Further Education and Training (FET)';
}

export function detectSaSubjectCategory(subjectName = '') {
  const s = String(subjectName || '').toLowerCase();

  if (/(physical sciences|natural sciences|life sciences|physics|chemistry|biology)/.test(s)) {
    return 'sciences';
  }
  if (/(mathematical literacy|math lit)/.test(s)) return 'math_lit';
  if (/(mathematics|maths)/.test(s)) return 'mathematics';
  if (/(english|afrikaans|isizulu|isixhosa|sepedi|setswana|sesotho|home language|first additional)/.test(s)) {
    return 'language';
  }
  if (/(accounting|business studies|economics|economic and management|ems)/.test(s)) {
    return 'commerce';
  }
  if (/(geography|history|social sciences)/.test(s)) return 'humanities';
  if (/(information technology|\bit\b|computer applications|\bcat\b|technology)/.test(s)) {
    return 'technology_it';
  }
  if (/(life orientation|creative arts)/.test(s)) return 'life_arts';

  return 'general';
}

export function getSaPaperOptions(subjectName = '', grade = 'Grade 10') {
  const phase = detectSaPhase(grade);
  const category = detectSaSubjectCategory(subjectName);
  const s = String(subjectName || '').toLowerCase();

  if (phase === 'Senior Phase') {
    return [
      {
        id: 'Paper 1',
        label: 'CAPS Controlled Test / Formal Examination',
        marks: 75,
        duration: '1½ Hours',
        desc: 'Section A (Objective & Short-Answer Knowledge) and Section B (Structured Application & Analysis) aligned to Senior Phase CAPS.',
      },
    ];
  }

  if (category === 'mathematics') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Algebra, Patterns, Functions, Calculus, Finance & Probability',
        marks: 150,
        duration: '3 Hours',
        desc: 'Algebraic equations/inequalities, sequences & series, functions & inverses, differential calculus, financial maths, and probability.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — Statistics, Analytical Geometry, Trigonometry & Euclidean Geometry',
        marks: 150,
        duration: '3 Hours',
        desc: 'Regression & correlation, analytical geometry (lines & circles), 2D/3D trigonometry, and Euclidean circle/proportion geometry.',
      },
    ];
  }

  if (category === 'math_lit') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Finance, Data Handling & Probability',
        marks: 150,
        duration: '3 Hours',
        desc: 'Taxation, tariffs, financial documents, inflation, statistical interpretation, and probability in South African contexts.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — Measurement, Maps, Plans & Probability',
        marks: 150,
        duration: '3 Hours',
        desc: 'Perimeter, area, surface area, volume, scale maps, floor/elevation plans, and packaging models.',
      },
    ];
  }

  if (s.includes('physical sciences')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Physics (Mechanics, Waves, Electricity & Matter)',
        marks: 150,
        duration: '3 Hours',
        desc: 'Section A (10 × 2m = 20m Multiple Choice) and Section B (130m Structured Physics Problems with DBE Formula Sheet style).',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — Chemistry (Organic, Rates, Equilibrium, Acids/Bases & Electrochemistry)',
        marks: 150,
        duration: '3 Hours',
        desc: 'Section A (10 × 2m = 20m Multiple Choice) and Section B (130m Structured Chemistry Problems).',
      },
    ];
  }

  if (s.includes('life sciences')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Reproduction, Nervous & Endocrine Systems, Homeostasis',
        marks: 150,
        duration: '2½ Hours',
        desc: 'Section A (50m Objective/Terminology/Columns) and Section B (2 × 50m Structured Data & Investigation Questions).',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — DNA, Meiosis, Genetics and Evolution',
        marks: 150,
        duration: '2½ Hours',
        desc: 'Section A (50m Objective/Terminology/Columns) and Section B (2 × 50m Structured Genetics & Evolution Questions).',
      },
    ];
  }

  if (category === 'language') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Language in Context (Comprehension, Summary & Visual Literacy)',
        marks: 70,
        duration: '2 Hours',
        desc: 'Section A Comprehension (30m), Section B Summary (10m), Section C Language Structures & Visual Literacy (30m).',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — Literature (Poetry, Novel & Drama)',
        marks: 80,
        duration: '2½ Hours',
        desc: 'Prescribed/unseen poetry, novel and drama contextual and literary essay questions.',
      },
      {
        id: 'Paper 3',
        label: 'Paper 3 (DBE/NSC) — Writing (Essays & Transactional Texts)',
        marks: 100,
        duration: '3 Hours',
        desc: 'Section A Extended Essay (50m) and Section B Two Transactional Texts (2 × 25m).',
      },
    ];
  }

  if (category === 'commerce') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Core Financial / Macro / Environment Focus',
        marks: 150,
        duration: '2 Hours',
        desc: 'DBE Commerce structure: Section A objective items, Section B compulsory structured items, Section C essay/analytical tasks.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — Managerial / Micro / Ventures & Roles Focus',
        marks: 150,
        duration: '2 Hours',
        desc: 'Applied South African case studies, calculations, reconciliations/budgets, and structured essays.',
      },
    ];
  }

  if (category === 'humanities') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (DBE/NSC) — Source-Based & Extended Writing / Physical & Mapwork',
        marks: 150,
        duration: '3 Hours',
        desc: 'Section A Source-Based / Short-Answer Questions and Section B Essay / Mapwork & GIS Application.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (DBE/NSC) — Source-Based & Extended Writing / Human, Economic & GIS',
        marks: 150,
        duration: '3 Hours',
        desc: 'Section A Source-Based / Data Analysis and Section B Extended Essay / Case Study & Mapwork.',
      },
    ];
  }

  return [
    {
      id: 'Paper 1',
      label: 'Paper 1 (DBE/NSC) — Core Theory & Applied Problem Solving',
      marks: 150,
      duration: '3 Hours',
      desc: 'Section A Short/Objective Questions and Section B Structured Scenario & Application Questions.',
    },
    {
      id: 'Paper 2',
      label: 'Paper 2 (DBE/NSC) — Systems, Analysis & Extended Case Study',
      marks: 150,
      duration: '3 Hours',
      desc: 'Multi-part integrated scenarios, data analysis, and structured problem solving.',
    },
  ];
}

export function buildSouthAfricaCapsPrompt({
  selectedGrade = 'Grade 12',
  activeSubject,
  examMode = 'CAT',
  paperCode = 'Paper 1',
  chosenStrand,
  chosenSubstrand,
  allTopics = [],
}) {
  const isCat = String(examMode || '').trim().toUpperCase() === 'CAT';
  const phase = detectSaPhase(selectedGrade);
  const category = detectSaSubjectCategory(activeSubject);
  const paperMeta =
    getSaPaperOptions(activeSubject, selectedGrade).find((p) => p.id === paperCode) ||
    getSaPaperOptions(activeSubject, selectedGrade)[0];

  const targetTotal = isCat ? 50 : paperMeta.marks;
  const secACount = isCat ? 5 : 10;
  const secBCount = isCat ? 2 : 5;
  const secAMarks = isCat ? 10 : Math.round(targetTotal * 0.2);
  const secBMarks = targetTotal - secAMarks;

  const scopeRule = isCat
    ? `This is a CAPS FORMAL SCHOOL-BASED ASSESSMENT (SBA) / CLASS TEST (${targetTotal} marks total) strictly assessing Strand: "${chosenStrand}" and Sub-strand: "${chosenSubstrand}".`
    : `This is a FULL DBE / NSC-STYLE CAPS EXAMINATION PAPER (${targetTotal} marks total, ${paperCode}, ${paperMeta.duration}) for ${selectedGrade} (${phase}) ${activeSubject}, emphasizing Strand "${chosenStrand}" and Sub-strand "${chosenSubstrand}".`;

  return `
You are a senior South African Department of Basic Education (DBE) / National Senior Certificate (NSC) examiner setting an authentic CAPS examination paper.

Country: South Africa
Curriculum: CAPS (Curriculum and Assessment Policy Statement)
Phase: ${phase}
Grade: ${selectedGrade}
Subject: ${activeSubject} (${category})
Assessment Format: ${examMode}
Paper: ${paperCode} (${paperMeta.label})
Duration: ${isCat ? '1 Hour' : paperMeta.duration}
Target Total Marks: ${targetTotal}
Selected Strand: ${chosenStrand}
Selected Sub-strand: ${chosenSubstrand}

CAPS Syllabus Topics Reference:
${allTopics.map((t) => `- ${t}`).join('\n') || '- Official South African DBE CAPS curriculum'}

DBE / NSC Setting Instructions:
1. ${scopeRule}
2. Follow authentic South African DBE / NSC exam conventions:
   - Use South African contexts, Rand (ZAR / R) currency, SARS/VAT (15%), Eskom/StatsSA/municipal/local geographical contexts where appropriate, SI units, and LaTeX math ($...$).
   - Include cognitive level progression (Level 1 Knowledge, Level 2 Routine Procedures, Level 3 Complex Procedures, Level 4 Problem Solving/Evaluation).
   - For Section A (${secAMarks} marks total across ${secACount} items): set multiple-choice questions (4 distinct options A–D, answer matching one option, integer marks, clear memo explanation).
   - For Section B (${secBMarks} marks total across ${secBCount} multi-part structured questions): use authentic DBE sub-numbering (e.g., 2.1, 2.2, 2.3.1, 2.3.2), show mark allocations in brackets like (3) or [4], include clean ASCII diagrams/tables/extracts in fenced code blocks (\`\`\`) where helpful, and provide a detailed DBE marking guideline ("marking_scheme") with tick-point breakdowns.
3. Ensure integer marks across section_a and section_b sum to exactly ${targetTotal}.

Respond ONLY with valid JSON:
{
  "paper_info": {
    "council": "DEPARTMENT OF BASIC EDUCATION — REPUBLIC OF SOUTH AFRICA (CAPS / NSC)",
    "assessment_title": "${isCat ? 'SCHOOL-BASED ASSESSMENT (SBA) / CONTROLLED TEST' : `NATIONAL SENIOR CERTIFICATE / CAPS ${paperCode.toUpperCase()}`}",
    "tier": "${phase.toUpperCase()} (${selectedGrade})",
    "paper": "${paperCode}",
    "duration": "${isCat ? '1 Hour' : paperMeta.duration}",
    "subject": "${activeSubject}",
    "exam_type": "${examMode}",
    "strand": "${chosenStrand}",
    "substrand": "${chosenSubstrand}",
    "total_marks": ${targetTotal}
  },
  "section_a": [
    {
      "number": 1,
      "marks": 2,
      "question": "string",
      "options": ["string", "string", "string", "string"],
      "answer": "string",
      "explanation": "string"
    }
  ],
  "section_b": [
    {
      "number": 2,
      "marks": 20,
      "title": "string",
      "description": "string",
      "marking_scheme": "string"
    }
  ]
}
`;
}

/**
 * Fetches South Africa CAPS subjects for a given grade from `caps_curriculum/{gradeId}/subjects`.
 */
export async function fetchSouthAfricaCurriculum(grade = 'Grade 10') {
  const gradeId = slugify(grade) || 'grade_10';
  const snap = await getDocs(collection(db, 'caps_curriculum', gradeId, 'subjects'));
  return snap.docs.map((d) => {
    const item = d.data();
    return {
      id: d.id,
      country: 'South Africa',
      curriculum: 'CAPS',
      phase: item.phase || detectSaPhase(grade),
      grade: item.grade || grade,
      subject: item.subject,
      icon: item.icon || '📚',
      color: item.color || '#2563eb',
      strands: Array.isArray(item.strands) ? item.strands : [],
    };
  });
}

/**
 * Generates a South African CAPS/DBE exam paper, saves it to `active_exams`, and returns it.
 */
export async function generateSouthAfricaExamPaper({
  grade = 'Grade 12',
  subject,
  examMode = 'CAT',
  paperCode = 'Paper 1',
  strand = '',
  substrand = '',
}) {
  const gradeId = slugify(grade);
  const subjectId = slugify(subject);

  let allTopics = [];
  try {
    const subjSnap = await getDoc(doc(db, 'caps_curriculum', gradeId, 'subjects', subjectId));
    if (subjSnap.exists()) {
      const sData = subjSnap.data();
      allTopics = (sData.strands || []).flatMap((s) => [s.strand, ...(s.substrands || [])]);
    }
  } catch (err) {
    console.warn('Could not load CAPS topic list from Firestore:', err);
  }

  const isCat = String(examMode || '').trim().toUpperCase() === 'CAT';
  const paperMeta =
    getSaPaperOptions(subject, grade).find((p) => p.id === paperCode) ||
    getSaPaperOptions(subject, grade)[0];
  const targetTotal = isCat ? 50 : paperMeta.marks;
  const chosenStrand = strand.trim() || 'All CAPS Strands';
  const chosenSubstrand = substrand.trim() || chosenStrand;

  const prompt = buildSouthAfricaCapsPrompt({
    selectedGrade: grade,
    activeSubject: subject,
    examMode,
    paperCode,
    chosenStrand,
    chosenSubstrand,
    allTopics,
  });

  const { parsed, model } = await callAiJson(prompt);
  const normalized = normalizeExamSections(parsed);

  if (!normalized.section_a.length || !normalized.section_b.length) {
    throw new Error('AI output did not contain valid section_a and section_b lists.');
  }

  const examId = `za_exam_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const computedTotal =
    normalized.section_a.reduce((acc, q) => acc + (Number(q.marks) || 0), 0) +
    normalized.section_b.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);

  const paper = {
    ...normalized,
    paper_info: {
      ...(normalized.paper_info || {}),
      exam_id: examId,
      country: 'South Africa',
      curriculum: 'CAPS',
      phase: detectSaPhase(grade),
      council: 'DEPARTMENT OF BASIC EDUCATION — REPUBLIC OF SOUTH AFRICA (CAPS / NSC)',
      assessment_title:
        normalized.paper_info?.assessment_title ||
        (isCat
          ? 'CAPS SCHOOL-BASED ASSESSMENT (SBA) TEST'
          : `NATIONAL SENIOR CERTIFICATE / CAPS ${paperCode.toUpperCase()}`),
      tier: `${detectSaPhase(grade).toUpperCase()} (${grade})`,
      paper: paperCode,
      duration: isCat ? '1 Hour' : paperMeta.duration,
      grade,
      subject,
      exam_type: examMode,
      strand: chosenStrand,
      substrand: chosenSubstrand,
      total_marks: computedTotal > 0 ? computedTotal : targetTotal,
      source: `online-ai (${model})`,
    },
  };

  await setDoc(doc(db, 'active_exams', examId), {
    ...paper,
    userId: auth.currentUser?.uid || null,
    created_at: serverTimestamp(),
  });

  return paper;
}

/**
 * Grades a Section B structured answer using DBE/NSC marking guidelines.
 */
export async function gradeSouthAfricaStructuredAnswer({
  prompt,
  studentAnswer,
  maxMarks = 10,
  markingScheme = '',
}) {
  const evalPrompt = `
You are a South African DBE / NSC senior marker grading a learner's structured response according to the official marking guideline (memorandum).

Question:
${prompt}

DBE Marking Guideline (Memo):
${markingScheme || 'Award marks for accurate steps, formulas, substitutions, biological/scientific/economic terminology, and final answers with units.'}

Learner Response:
${studentAnswer}

Maximum Marks: ${maxMarks}

Respond ONLY with valid JSON:
{
  "awarded_marks": <integer between 0 and ${maxMarks}>,
  "max_marks": ${maxMarks},
  "feedback": "Clear DBE marker feedback in Markdown showing where marks (✓) were earned and how to improve."
}
`;

  const { parsed } = await callAiJson(evalPrompt);
  const awarded_marks = Math.max(0, Math.min(maxMarks, Number(parsed.awarded_marks) || 0));

  return {
    awarded_marks,
    max_marks: maxMarks,
    feedback: parsed.feedback || '',
  };
}

/**
 * Records the completed South African CAPS exam in `exam_results` and deletes the temporary `active_exams` doc.
 */
export async function submitSouthAfricaExamAndCleanup({
  examId,
  grade,
  subject,
  paperCode = 'Paper 1',
  examMode = 'CAT',
  strand = '',
  substrand = '',
  score,
  totalMarks,
}) {
  const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 1000) / 10 : 0;
  const xpEarned = Math.max(10, score * 3);

  // NSC Achievement Level (1–7)
  let nscLevel = 1;
  if (percentage >= 80) nscLevel = 7;
  else if (percentage >= 70) nscLevel = 6;
  else if (percentage >= 60) nscLevel = 5;
  else if (percentage >= 50) nscLevel = 4;
  else if (percentage >= 40) nscLevel = 3;
  else if (percentage >= 30) nscLevel = 2;

  const resultRef = await addDoc(collection(db, 'exam_results'), {
    userId: auth.currentUser?.uid || null,
    country: 'South Africa',
    curriculum: 'CAPS',
    phase: detectSaPhase(grade),
    exam_id: examId,
    grade,
    subject,
    paper: paperCode,
    exam_type: examMode,
    strand,
    substrand,
    score,
    total_marks: totalMarks,
    percentage,
    nsc_level: nscLevel,
    xp_earned: xpEarned,
    submitted_at: serverTimestamp(),
  });

  let tempDeleted = false;
  if (examId) {
    await deleteDoc(doc(db, 'active_exams', examId));
    tempDeleted = true;
  }

  return {
    status: 'recorded',
    id: resultRef.id,
    exam_id: examId,
    percentage,
    nsc_level: nscLevel,
    xp_earned: xpEarned,
    temp_json_deleted: tempDeleted,
  };
}