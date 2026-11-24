import React, { useState, useEffect } from 'react';
import MathText from '../components/MathText';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export default function ExamPage({ selectedGrade = 'Grade 10' }) {
  // Curriculum state from backend
  const [curriculumSubjects, setCurriculumSubjects] = useState([]);
  const [loadingCurriculum, setLoadingCurriculum] = useState(false);

  // Form controls (no auto-generation on load)
  const [examMode, setExamMode] = useState('CAT'); // 'CAT' | 'FULL EXAM'
  const [activeSubject, setActiveSubject] = useState('');
  const [selectedStrand, setSelectedStrand] = useState('');
  const [selectedSubstrand, setSelectedSubstrand] = useState('');

  // Generation & Progress Bar state
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Active Exam Paper state
  const [paper, setPaper] = useState(null);
  const [activeSection, setActiveSection] = useState('A');

  // Section I state
  const [qIndex, setQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [sectionAScore, setSectionAScore] = useState(0);

  // Section II state
  const [bIndex, setBIndex] = useState(0);
  const [essayInput, setEssayInput] = useState('');
  const [gradingLoading, setGradingLoading] = useState(false);
  const [essayResult, setEssayResult] = useState(null);
  const [sectionBScore, setSectionBScore] = useState(0);

  // Completion & DB submission state
  const [examFinished, setExamFinished] = useState(false);
  const [submittingResult, setSubmittingResult] = useState(false);
  const [submissionReceipt, setSubmissionReceipt] = useState(null);

  // Load KICD subjects, strands, and sub-strands when grade changes
  useEffect(() => {
    let cancelled = false;

    const loadCurriculum = async () => {
      setLoadingCurriculum(true);
      setErrorMsg('');
      try {
        const res = await fetch(
          `${API_BASE}/api/exams/curriculum?grade=${encodeURIComponent(selectedGrade)}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Failed to load curriculum');
        if (cancelled) return;

        const subjects = data.subjects || [];
        setCurriculumSubjects(subjects);

        if (subjects.length > 0) {
          const firstSubj = subjects[0];
          const firstStrand = firstSubj.strands?.[0];
          const firstSubstrand = firstStrand?.substrands?.[0] || '';

          setActiveSubject(firstSubj.subject);
          setSelectedStrand(firstStrand?.strand || '');
          setSelectedSubstrand(firstSubstrand);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.message || 'Could not load KICD curriculum from backend.');
        }
      } finally {
        if (!cancelled) setLoadingCurriculum(false);
      }
    };

    loadCurriculum();
    return () => {
      cancelled = true;
    };
  }, [selectedGrade]);

  // Smooth simulated progress bar while waiting for AI JSON generation
  useEffect(() => {
    if (!generating) return;

    const stages = [
      { threshold: 20, label: '📡 Connecting to KNEC Online AI Examiner...' },
      { threshold: 45, label: '📚 Mapping KICD Strand & Sub-strand Outcomes...' },
      { threshold: 72, label: '✍️ Generating Section I & Section II Questions...' },
      { threshold: 92, label: '🗂️ Writing Temporary Exam JSON & Marking Scheme...' }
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
  }, [generating]);

  const currentSubjectObj = curriculumSubjects.find((s) => s.subject === activeSubject);
  const availableStrands = currentSubjectObj?.strands || [];
  const currentStrandObj = availableStrands.find((st) => st.strand === selectedStrand);
  const availableSubstrands = currentStrandObj?.substrands || [];

  const handleSubjectChange = (newSubject) => {
    setActiveSubject(newSubject);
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

  // Triggered ONLY when user submits the setup form
  const handleGeneratePaper = async (e) => {
    e.preventDefault();
    if (!activeSubject || generating) return;

    setGenerating(true);
    setProgress(8);
    setProgressStage('🚀 Initializing KICD Exam Engine...');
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
      const formData = new URLSearchParams();
      formData.append('grade', selectedGrade);
      formData.append('subject', activeSubject);
      formData.append('exam_type', examMode);
      formData.append('strand', selectedStrand);
      formData.append('substrand', selectedSubstrand);

      const res = await fetch(`${API_BASE}/api/exams/generate-paper`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to generate exam paper');
      }

      setProgress(100);
      setProgressStage('✅ 100% Ready! Launching Examination Paper...');
      setTimeout(() => {
        setPaper(data);
        setGenerating(false);
      }, 450);
    } catch (err) {
      setGenerating(false);
      setProgress(0);
      setErrorMsg(err.message || 'Could not generate exam paper.');
    }
  };

  const sectionAQuestions = paper?.section_a || [];
  const sectionBQuestions = paper?.section_b || [];
  const currentAQ = sectionAQuestions[qIndex];
  const currentBQ = sectionBQuestions[bIndex];

  const totalEarnedMarks = sectionAScore + sectionBScore;
  const totalPossibleMarks =
    paper?.paper_info?.total_marks || (examMode === 'CAT' ? 30 : 100);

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
      const formData = new URLSearchParams();
      formData.append('prompt', currentBQ.description);
      formData.append('student_answer', essayInput);
      formData.append('max_marks', String(currentBQ.marks || 10));
      formData.append('marking_scheme', currentBQ.marking_scheme || '');

      const res = await fetch(`${API_BASE}/api/exams/grade-essay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'AI grading failed');

      setEssayResult(data);
      setSectionBScore((prev) => prev + (data.awarded_marks || 0));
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

  // Records result in SQLite backend AND deletes temporary JSON file
  const finishAndSubmitExam = async (finalSecA = sectionAScore, finalSecB = sectionBScore) => {
    const finalScore = finalSecA + finalSecB;
    setExamFinished(true);
    setSubmittingResult(true);

    try {
      const formData = new URLSearchParams();
      formData.append('exam_id', paper?.paper_info?.exam_id || `exam_${Date.now()}`);
      formData.append('grade', selectedGrade);
      formData.append('subject', activeSubject);
      formData.append('exam_type', examMode);
      formData.append('strand', selectedStrand);
      formData.append('substrand', selectedSubstrand);
      formData.append('score', String(finalScore));
      formData.append('total_marks', String(totalPossibleMarks));

      const res = await fetch(`${API_BASE}/api/exams/submit-paper`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
      });

      const receipt = await res.json();
      if (res.ok) {
        setSubmissionReceipt(receipt);
      }

      // Also sync localStorage dashboard history
      const history = JSON.parse(localStorage.getItem('learnmate_exam_history') || '[]');
      history.push({
        grade: selectedGrade,
        subject: activeSubject,
        topic: selectedSubstrand || selectedStrand,
        mode: examMode,
        score: finalScore,
        total: totalPossibleMarks,
        timestamp: new Date().toISOString()
      });
      localStorage.setItem('learnmate_exam_history', JSON.stringify(history));
    } catch (e) {
      console.error('Could not record exam submission:', e);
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
      <style>{`
        .exam-hero-card {
          background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #311042 100%);
          border: 2px solid #ec4899;
          box-shadow: 0 12px 35px rgba(15, 23, 42, 0.35), 0 0 25px rgba(236, 72, 153, 0.25);
        }
        .gold-divider {
          height: 2px;
          background: linear-gradient(90deg, transparent, #facc15, #ec4899, #38bdf8, transparent);
          background-size: 200% 100%;
          animation: sweepGold 3s linear infinite;
        }
        @keyframes sweepGold {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .mode-pill-card {
          cursor: pointer;
          transition: all 0.2s ease;
          background: rgba(255, 255, 255, 0.06);
          border: 2px solid rgba(255, 255, 255, 0.16);
        }
        .mode-pill-card:hover {
          transform: translateY(-2px);
          border-color: #38bdf8;
        }
        .mode-pill-card.active {
          background: linear-gradient(135deg, rgba(236, 72, 153, 0.32), rgba(56, 189, 248, 0.25));
          border-color: #facc15;
          box-shadow: 0 0 20px rgba(250, 204, 21, 0.3);
        }
        .substrand-radio-card {
          cursor: pointer;
          transition: all 0.18s ease;
          background: rgba(15, 23, 42, 0.72);
          border: 1.5px solid rgba(255, 255, 255, 0.15);
        }
        .substrand-radio-card:hover {
          border-color: #38bdf8;
          background: rgba(30, 41, 59, 0.9);
        }
        .substrand-radio-card.selected {
          border-color: #ec4899;
          background: linear-gradient(90deg, rgba(236, 72, 153, 0.28), rgba(56, 189, 248, 0.18));
          box-shadow: 0 0 15px rgba(236, 72, 153, 0.35);
        }
      `}</style>

      {errorMsg && (
        <div className="alert alert-danger rounded-4 shadow-sm mb-4 d-flex justify-content-between align-items-center">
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
        <div className="exam-hero-card p-4 p-md-5 rounded-4 text-white mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <span
              className="badge rounded-pill px-3 py-1 fw-bold text-dark"
              style={{ background: 'linear-gradient(90deg, #facc15, #fb923c)' }}
            >
              🇰🇪 KNEC / KICD EXAMINATION ENGINE
            </span>
            <span className="badge bg-info text-dark rounded-pill px-3 py-1 fw-bold">
              {selectedGrade}
            </span>
          </div>

          <h2 className="fw-bold mb-1" style={{ color: '#38bdf8' }}>
            Configure Your Assessment Paper
          </h2>
          <p className="text-light opacity-75 mb-3">
            Select your exam tier, subject, curriculum strand, and specific sub-strand below, then click <strong>Generate Exam</strong>.
          </p>

          <div className="gold-divider mb-4" />

          <form onSubmit={handleGeneratePaper}>
            {/* STEP 1: EXAM TYPE */}
            <div className="mb-4">
              <label className="form-label fw-bold text-warning small text-uppercase">
                1. Choose Assessment Format
              </label>
              <div className="row g-3">
                {[
                  {
                    id: 'CAT',
                    title: '📝 Continuous Assessment Test (CAT)',
                    marks: '30 Marks',
                    desc: 'Focused assessment targeting your selected sub-strand'
                  },
                  {
                    id: 'FULL EXAM',
                    title: '🏆 Full KNEC Examination Paper',
                    marks: '100 Marks',
                    desc: 'Comprehensive Section I & Section II paper across the curriculum'
                  }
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

            {/* STEP 2 & 3: SUBJECT & STRAND */}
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
                  3. Select Curriculum Strand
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
            </div>

            {/* STEP 4: SUB-STRAND RADIO BUTTONS */}
            <div className="mb-4">
              <label className="form-label fw-bold text-warning small text-uppercase d-block mb-2">
                4. Choose Target Sub-Strand (Radio Selection)
              </label>

              {loadingCurriculum ? (
                <div className="text-light opacity-75 py-2">Loading KICD sub-strands...</div>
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
                          name="kicd_substrand"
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

            {/* PROGRESS BAR OR GENERATE CTA */}
            {generating ? (
              <div
                className="p-4 rounded-4 mt-3"
                style={{
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '2px solid #38bdf8'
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
                      transition: 'width 0.35s ease'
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
                  💾 Questions are cached temporarily as JSON during your attempt and recorded in your database upon submission.
                </small>
                <button
                  type="submit"
                  className="btn btn-lg rounded-pill px-5 py-3 fw-bold fs-5 text-dark shadow-lg"
                  disabled={!activeSubject || loadingCurriculum}
                  style={{
                    background: 'linear-gradient(90deg, #facc15 0%, #38bdf8 100%)',
                    border: '2px solid #fff'
                  }}
                >
                  ⚡ Generate {examMode} Paper
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* ==================== 2. ACTIVE EXAM PAPER VIEW ==================== */}
      {paper && (
        <>
          {/* KNEC PAPER HEADER HUD */}
          <div
            className="p-4 rounded-4 mb-4 text-white shadow-lg d-flex flex-wrap justify-content-between align-items-center gap-3"
            style={{
              background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%)',
              border: '2px solid #facc15'
            }}
          >
            <div>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <span
                  className="badge rounded-pill px-3 py-1 fw-bold text-dark"
                  style={{ backgroundColor: '#facc15' }}
                >
                  {paper?.paper_info?.council || 'KENYA NATIONAL EXAMINATIONS COUNCIL'}
                </span>
                <span className="badge bg-info text-dark rounded-pill fw-bold">{examMode}</span>
                {paper?.paper_info?.source?.startsWith('online-ai') && (
                  <span className="badge bg-success rounded-pill fw-bold">
                    🌐 {paper.paper_info.source}
                  </span>
                )}
              </div>
              <h3 className="fw-bold font-fun mb-1 text-white">{activeSubject}</h3>
              <div className="small text-warning fw-semibold">
                🎯 {paper?.paper_info?.substrand || selectedSubstrand}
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
                onClick={resetToSetupForm}
                className="btn btn-sm btn-outline-light rounded-pill px-3 fw-bold"
              >
                🎛️ Change Topic / Setup
              </button>
            </div>
          </div>

          {/* EXAM COMPLETION & DATABASE RECEIPT */}
          {examFinished ? (
            <div className="glass-panel p-5 rounded-4 text-center shadow-lg">
              <span className="display-2 d-block mb-3">🏆</span>
              <h2 className="fw-bold font-fun text-dark mb-2">Examination Submitted & Recorded!</h2>
              <p className="fs-4 text-dark mb-3">
                Final Score: <strong>{totalEarnedMarks} / {totalPossibleMarks} Marks</strong> (
                {totalPossibleMarks > 0
                  ? Math.round((totalEarnedMarks / totalPossibleMarks) * 100)
                  : 0}
                %)
              </p>

              {submittingResult ? (
                <p className="text-primary fw-bold">
                  💾 Recording marks to database & cleaning up temporary question file...
                </p>
              ) : submissionReceipt ? (
                <div
                  className="p-3 rounded-4 mx-auto mb-4 text-start"
                  style={{
                    maxWidth: '520px',
                    backgroundColor: '#ecfdf5',
                    border: '2px solid #10b981'
                  }}
                >
                  <div className="fw-bold text-success mb-1">
                    ✅ Saved to LearnMate SQLite Database (`exam_results`)
                  </div>
                  <div className="small text-dark">
                    • <strong>Exam ID:</strong> {submissionReceipt.exam_id}
                    <br />• <strong>XP Earned:</strong> +{submissionReceipt.xp_earned} XP
                    <br />• <strong>Temporary JSON File:</strong>{' '}
                    {submissionReceipt.temp_json_deleted
                      ? 'Deleted from server after submission 🧹'
                      : 'Cleaned up'}
                  </div>
                </div>
              ) : null}

              <button
                onClick={resetToSetupForm}
                className="btn btn-gradient rounded-pill px-5 py-3 fw-bold fs-5 shadow"
              >
                📝 Configure Another Exam
              </button>
            </div>
          ) : activeSection === 'A' && currentAQ ? (
            <div className="glass-panel p-4 rounded-4 shadow-lg">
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
                        cursor: isAnswered ? 'default' : 'pointer'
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
            <div className="glass-panel p-4 rounded-4 shadow-lg">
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
                          🏅 Examiner Score: {essayResult.awarded_marks} /{' '}
                          {essayResult.max_marks} Marks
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