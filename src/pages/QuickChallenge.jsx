import React, { useState, useEffect, useRef } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

const EMOJI_BANK = [
  { icon: '🍎', name: 'Apple' },
  { icon: '🚀', name: 'Rocket' },
  { icon: '💎', name: 'Gem' },
  { icon: '⚡', name: 'Bolt' },
  { icon: '🍕', name: 'Pizza' },
  { icon: '👾', name: 'Alien' },
  { icon: '🔮', name: 'Orb' },
  { icon: '👑', name: 'Crown' },
  { icon: '🦁', name: 'Lion' },
  { icon: '🧬', name: 'DNA' }
];

const DISTRACTIONS = [
  '⚠️ SYSTEM OVERLOAD: Solve before core meltdown!',
  '👾 ALIEN INTERCEPT: Decode the variables!',
  '🔥 COMBO MULTIPLIER ACTIVE: Keep the streak alive!',
  '⚡ TURBO CORE ENGAGED: Mental math at light speed!',
  '🛡️ SHIELD INTEGRITY CRITICAL: Do not miss!'
];

// Procedural Emoji Algebra Generator (Levels 1, 2, and 3)
function generateEmojiAlgebra(level) {
  const shuffled = [...EMOJI_BANK].sort(() => 0.5 - Math.random());
  const [e1, e2, e3] = shuffled;
  const distractionText = DISTRACTIONS[Math.floor(Math.random() * DISTRACTIONS.length)];

  if (level === 1) {
    // Level 1: 1 Unknown, 1 Equation (e.g., 2🍎 + 5 = 17  =>  🍎 = ?)
    const x = Math.floor(Math.random() * 11) + 2; // 2..12
    const coeff = Math.floor(Math.random() * 4) + 2; // 2..5
    const offset = Math.floor(Math.random() * 15) + 1;
    const isAdd = Math.random() > 0.35;
    const rhs = isAdd ? coeff * x + offset : coeff * x - offset;

    return {
      id: Date.now(),
      mode: 'algebra',
      level: 1,
      equations: [
        `${coeff}${e1.icon} ${isAdd ? '+' : '−'} ${offset} = ${rhs}`
      ],
      targetEmoji: e1.icon,
      targetName: e1.name,
      answer: x,
      distractionText,
      complexity: 'LVL 1 • 1 UNKNOWN'
    };
  }

  if (level === 2) {
    // Level 2: 2 Unknowns, 2 Equations (e.g., 🍎 + 🚀 = 14, 🍎 − 🚀 = 4 => 🚀 = ?)
    const x = Math.floor(Math.random() * 9) + 4; // 4..12
    let y = Math.floor(Math.random() * 8) + 2;  // 2..9
    if (x === y) y += 1;

    const eq1 = `${e1.icon} + ${e2.icon} = ${x + y}`;
    const variant = Math.floor(Math.random() * 3);
    let eq2 = '';

    if (variant === 0 && x > y) {
      eq2 = `${e1.icon} − ${e2.icon} = ${x - y}`;
    } else if (variant === 1) {
      eq2 = `2${e1.icon} + ${e2.icon} = ${2 * x + y}`;
    } else {
      eq2 = `${e1.icon} + 2${e2.icon} = ${x + 2 * y}`;
    }

    const askFirst = Math.random() > 0.5;
    return {
      id: Date.now(),
      mode: 'algebra',
      level: 2,
      equations: [eq1, eq2],
      targetEmoji: askFirst ? e1.icon : e2.icon,
      targetName: askFirst ? e1.name : e2.name,
      answer: askFirst ? x : y,
      distractionText,
      complexity: 'LVL 2 • 2 UNKNOWNS'
    };
  }

  // Level 3: 3 Unknowns, 3 Equations (Triangular / System cascade)
  const x = Math.floor(Math.random() * 7) + 3; // 3..9
  const y = Math.floor(Math.random() * 7) + 2; // 2..8
  const z = Math.floor(Math.random() * 7) + 2; // 2..8

  const eq1 = `2${e1.icon} = ${2 * x}`;
  const eq2 = `${e1.icon} + ${e2.icon} = ${x + y}`;
  const eq3 = `${e1.icon} + ${e2.icon} + ${e3.icon} = ${x + y + z}`;

  // Shuffle equation order so player has to scan the system
  const equations = [eq1, eq2, eq3].sort(() => 0.5 - Math.random());

  return {
    id: Date.now(),
    mode: 'algebra',
    level: 3,
    equations,
    targetEmoji: e3.icon,
    targetName: e3.name,
    answer: z,
    distractionText,
    complexity: 'LVL 3 • 3 UNKNOWNS'
  };
}

export default function QuickChallenge({ selectedGrade = 'Grade 10' }) {
  const [gameState, setGameState] = useState('lobby'); // 'lobby' | 'playing' | 'gameover'
  const [gameMode, setGameMode] = useState('algebra'); // 'arithmetic' | 'algebra'
  const [difficulty, setDifficulty] = useState('medium'); // arithmetic: easy|medium|hard
  const [algebraLevel, setAlgebraLevel] = useState(1); // algebra: 1 | 2 | 3

  const [question, setQuestion] = useState(null);
  const [userAnswer, setUserAnswer] = useState('');
  const [score, setScore] = useState(0);
  const [questionsAttempted, setQuestionsAttempted] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(60);
  const [feedback, setFeedback] = useState(null); // { type: 'hit' | 'miss', text: string }
  const [screenEffect, setScreenEffect] = useState(''); // 'shake' | 'flash-hit' | ''
  const [saving, setSaving] = useState(false);

  const inputRef = useRef(null);

  const getMaxDuration = () => {
    if (gameMode === 'arithmetic') return 60;
    return algebraLevel === 1 ? 75 : algebraLevel === 2 ? 90 : 120;
  };

  // Load next Arithmetic or Emoji Algebra problem
  const loadNextQuestion = async (mode = gameMode, diff = difficulty, algLvl = algebraLevel) => {
    if (mode === 'algebra') {
      const nextAlg = generateEmojiAlgebra(algLvl);
      setQuestion(nextAlg);
      setUserAnswer('');
      setTimeout(() => inputRef.current?.focus(), 50);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/challenge/next?difficulty=${diff}`);
      const data = await res.json();
      setQuestion({ ...data, mode: 'arithmetic' });
    } catch (err) {
      const a = Math.floor(Math.random() * 41) + 20;
      const b = Math.floor(Math.random() * 20) + 1;
      setQuestion({
        id: Date.now(),
        mode: 'arithmetic',
        expression: `${a} - ${b}`,
        distractionText: '⚡ Lightning Round! Stay sharp!',
        answer: a - b,
        complexity: diff
      });
    }
    setUserAnswer('');
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const startGame = () => {
    const duration = getMaxDuration();
    setScore(0);
    setQuestionsAttempted(0);
    setStreak(0);
    setBestStreak(0);
    setLives(3);
    setTimeLeft(duration);
    setFeedback(null);
    setScreenEffect('');
    setGameState('playing');
    loadNextQuestion(gameMode, difficulty, algebraLevel);
  };

  const saveChallengeResult = async (finalScore, totalQs) => {
    setSaving(true);
    const modeLabel =
      gameMode === 'algebra'
        ? `Emoji Algebra (Level ${algebraLevel})`
        : `Speed Math (${difficulty.toUpperCase()})`;
    const topicLabel =
      gameMode === 'algebra'
        ? `${algebraLevel}-Variable Simultaneous Equations`
        : 'Mental Arithmetic Blitz';

    const totalMarks = Math.max(totalQs * 10, finalScore);
    const xpEarned = finalScore * 2;

    try {
      const formData = new URLSearchParams();
      formData.append('assessment_type', 'Quick Challenge');
      formData.append('subject', modeLabel);
      formData.append('topic', topicLabel);
      formData.append('score', String(finalScore));
      formData.append('total_marks', String(totalMarks));
      formData.append('xp_earned', String(xpEarned));

      await fetch(`${API_BASE}/api/challenge/save-score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
      });

      const history = JSON.parse(localStorage.getItem('learnmate_exam_history') || '[]');
      history.push({
        type: 'Quick Challenge',
        grade: selectedGrade,
        subject: modeLabel,
        topic: topicLabel,
        score: finalScore,
        total: totalMarks,
        xpEarned,
        timestamp: new Date().toISOString()
      });
      localStorage.setItem('learnmate_exam_history', JSON.stringify(history));
    } catch (e) {
      console.error('Could not save Quick Challenge score:', e);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (gameState !== 'playing') return;

    if (timeLeft <= 0 || lives <= 0) {
      setGameState('gameover');
      saveChallengeResult(score, questionsAttempted);
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [gameState, timeLeft, lives]);

  const triggerEffect = (effectName) => {
    setScreenEffect(effectName);
    setTimeout(() => setScreenEffect(''), 420);
  };

  const handleAnswerSubmit = (e) => {
    e.preventDefault();
    if (!question || userAnswer.trim() === '' || gameState !== 'playing') return;

    const numericAns = Number(userAnswer.trim());
    setQuestionsAttempted((prev) => prev + 1);

    if (numericAns === question.answer) {
      const newStreak = streak + 1;
      const basePoints = gameMode === 'algebra' ? algebraLevel * 15 : 10;
      const comboBonus = newStreak >= 3 ? 10 : 0;
      const points = basePoints + comboBonus;

      setScore((prev) => prev + points);
      setStreak(newStreak);
      if (newStreak > bestStreak) setBestStreak(newStreak);
      triggerEffect('flash-hit');

      setFeedback({
        type: 'hit',
        text:
          newStreak >= 3
            ? `🔥 ${newStreak}x OVERDRIVE! +${points} PTS`
            : `⚡ CRITICAL HIT! +${points} PTS`
      });
      loadNextQuestion(gameMode, difficulty, algebraLevel);
    } else {
      setStreak(0);
      setLives((prev) => prev - 1);
      triggerEffect('shake');

      const reveal =
        question.mode === 'algebra'
          ? `${question.targetEmoji} = ${question.answer}`
          : `${question.expression} = ${question.answer}`;

      setFeedback({
        type: 'miss',
        text: `💥 SHIELD BREACH! Answer was ${reveal}`
      });
      if (lives - 1 > 0) {
        loadNextQuestion(gameMode, difficulty, algebraLevel);
      }
    }
  };

  // SVG Circular Reactor Timer Calculations
  const maxDur = getMaxDuration();
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (timeLeft / maxDur) * circumference;
  const timerColor = timeLeft <= 10 ? '#ef4444' : timeLeft <= 25 ? '#facc15' : '#38bdf8';

  return (
    <div
      className={`arcade-engine-chassis p-4 rounded-4 text-white position-relative overflow-hidden ${screenEffect}`}
      style={{ minHeight: '78vh' }}
    >
      {/* EMBEDDED GAME ENGINE CSS & KEYFRAMES */}
      <style>{`
        .arcade-engine-chassis {
          background:
            radial-gradient(circle at 85% 15%, rgba(236, 72, 153, 0.25) 0%, transparent 45%),
            radial-gradient(circle at 15% 85%, rgba(56, 189, 248, 0.22) 0%, transparent 45%),
            linear-gradient(160deg, #090d16 0%, #131b2e 50%, #1e1035 100%);
          border: 2px solid #38bdf8;
          box-shadow:
            0 0 35px rgba(56, 189, 248, 0.25),
            inset 0 0 40px rgba(0, 0, 0, 0.75);
        }

        /* Subtle 3D Perspective Grid Floor */
        .arcade-grid-bg {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(rgba(56, 189, 248, 0.08) 1px, transparent 1px),
            linear-gradient(90deg, rgba(236, 72, 153, 0.08) 1px, transparent 1px);
          background-size: 36px 36px;
          pointer-events: none;
          z-index: 0;
        }

        /* CRT Scanline Overlay */
        .arcade-scanlines {
          position: absolute;
          inset: 0;
          background: repeating-linear-gradient(
            0deg,
            rgba(0, 0, 0, 0.16) 0px,
            rgba(0, 0, 0, 0.16) 1px,
            transparent 1px,
            transparent 3px
          );
          pointer-events: none;
          z-index: 1;
        }

        .arcade-content {
          position: relative;
          z-index: 2;
        }

        /* Gold Light Sweep Divider */
        .gold-sweep-line {
          height: 2px;
          background: linear-gradient(90deg, transparent, #facc15, #ec4899, #38bdf8, transparent);
          background-size: 200% 100%;
          animation: sweepLine 3s linear infinite;
        }

        @keyframes sweepLine {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }

        /* Game Engine Tactile Buttons */
        .engine-btn {
          transition: transform 0.12s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.15s ease;
        }
        .engine-btn:hover {
          transform: translateY(-2px) scale(1.02);
        }
        .engine-btn:active {
          transform: translateY(3px) scale(0.98);
        }

        /* Equation Hologram Stage */
        .holo-stage {
          background: rgba(9, 14, 28, 0.85);
          backdrop-filter: blur(12px);
          border: 2px solid rgba(56, 189, 248, 0.6);
          box-shadow:
            0 0 28px rgba(56, 189, 248, 0.25),
            inset 0 0 24px rgba(236, 72, 153, 0.15);
        }

        .emoji-pop {
          display: inline-block;
          animation: floatEmoji 2.6s ease-in-out infinite;
          filter: drop-shadow(0 0 8px rgba(250, 204, 21, 0.45));
        }

        @keyframes floatEmoji {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }

        /* Hit & Miss Screen Feedback */
        .shake {
          animation: chassisShake 0.4s cubic-bezier(.36,.07,.19,.97) both;
          border-color: #ef4444 !important;
        }
        .flash-hit {
          box-shadow: 0 0 45px rgba(34, 197, 94, 0.65), inset 0 0 30px rgba(34, 197, 94, 0.3) !important;
          border-color: #22c55e !important;
        }

        @keyframes chassisShake {
          10%, 90% { transform: translate3d(-2px, 0, 0); }
          20%, 80% { transform: translate3d(4px, 0, 0); }
          30%, 50%, 70% { transform: translate3d(-6px, 0, 0); }
          40%, 60% { transform: translate3d(6px, 0, 0); }
        }

        .hud-chip {
          background: rgba(15, 23, 42, 0.82);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.15);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
        }
      `}</style>

      {/* BACKGROUND GRAPHIC LAYERS */}
      <div className="arcade-grid-bg" />
      <div className="arcade-scanlines" />

      {/* DECORATIVE SVG CORNER BRACKETS */}
      <svg className="position-absolute top-0 start-0 m-2 opacity-75" width="36" height="36" viewBox="0 0 36 36" fill="none">
        <path d="M2 34V2H34" stroke="#facc15" strokeWidth="3" />
      </svg>
      <svg className="position-absolute top-0 end-0 m-2 opacity-75" width="36" height="36" viewBox="0 0 36 36" fill="none">
        <path d="M34 34V2H2" stroke="#ec4899" strokeWidth="3" />
      </svg>
      <svg className="position-absolute bottom-0 start-0 m-2 opacity-75" width="36" height="36" viewBox="0 0 36 36" fill="none">
        <path d="M2 2V34H34" stroke="#ec4899" strokeWidth="3" />
      </svg>
      <svg className="position-absolute bottom-0 end-0 m-2 opacity-75" width="36" height="36" viewBox="0 0 36 36" fill="none">
        <path d="M34 2V34H2" stroke="#facc15" strokeWidth="3" />
      </svg>

      <div className="arcade-content">
        {/* ==================== TOP ENGINE HUD ==================== */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pb-3">
          <div className="d-flex align-items-center gap-3">
            {/* Custom SVG Game Emblem */}
            <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
              <polygon
                points="24,2 44,13 44,35 24,46 4,35 4,13"
                fill="rgba(236,72,153,0.2)"
                stroke="#facc15"
                strokeWidth="2.5"
              />
              <text x="50%" y="56%" dominantBaseline="middle" textAnchor="middle" fontSize="20">
                {gameMode === 'algebra' ? '🧬' : '⚡'}
              </text>
            </svg>

            <div>
              <div className="d-flex align-items-center gap-2">
                <span
                  className="badge rounded-pill px-2 py-1 fw-bold text-dark"
                  style={{ background: 'linear-gradient(90deg, #facc15, #fb923c)', fontSize: '0.68rem' }}
                >
                  LEARNMATE ENGINE v2.6
                </span>
                <span className="small text-info fw-semibold">{selectedGrade}</span>
              </div>
              <h3
                className="fw-bold mb-0"
                style={{
                  color: '#38bdf8',
                  textShadow: '0 0 14px rgba(56, 189, 248, 0.65)',
                  letterSpacing: '0.5px'
                }}
              >
                {gameMode === 'algebra' ? 'Emoji Algebra Decoder' : 'Speed Arithmetic Blitz'}
              </h3>
            </div>
          </div>

          {/* ACTIVE GAMEPLAY TELEMETRY */}
          {gameState === 'playing' && (
            <div className="d-flex flex-wrap align-items-center gap-2">
              {/* SVG Shield Hearts */}
              <div className="hud-chip px-3 py-2 rounded-4 d-flex align-items-center gap-2">
                <div>
                  <small className="d-block text-danger fw-bold" style={{ fontSize: '0.62rem' }}>
                    SHIELDS
                  </small>
                  <div className="d-flex gap-1 mt-1">
                    {[1, 2, 3].map((slot) => (
                      <svg key={slot} width="20" height="20" viewBox="0 0 24 24">
                        <path
                          d="M12 2L3 6v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V6l-9-4z"
                          fill={slot <= lives ? '#ec4899' : '#1e293b'}
                          stroke={slot <= lives ? '#fbcfe8' : '#475569'}
                          strokeWidth="1.5"
                        />
                      </svg>
                    ))}
                  </div>
                </div>
              </div>

              {/* Streak Multiplier */}
              <div className="hud-chip px-3 py-2 rounded-4 border-warning">
                <small className="d-block text-warning fw-bold" style={{ fontSize: '0.62rem' }}>
                  COMBO
                </small>
                <span className="fs-5 fw-bold text-warning">{streak}x 🔥</span>
              </div>

              {/* Score */}
              <div className="hud-chip px-3 py-2 rounded-4 border-info">
                <small className="d-block text-info fw-bold" style={{ fontSize: '0.62rem' }}>
                  SCORE
                </small>
                <span className="fs-5 fw-bold text-info">{score}</span>
              </div>

              {/* SVG Circular Reactor Timer */}
              <div className="hud-chip px-3 py-1 rounded-4 d-flex align-items-center gap-2">
                <div className="position-relative d-flex align-items-center justify-content-center" style={{ width: 60, height: 60 }}>
                  <svg width="60" height="60" style={{ transform: 'rotate(-90deg)' }}>
                    <circle
                      cx="30"
                      cy="30"
                      r={radius}
                      fill="transparent"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="30"
                      cy="30"
                      r={radius}
                      fill="transparent"
                      stroke={timerColor}
                      strokeWidth="5"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.3s ease' }}
                    />
                  </svg>
                  <span
                    className="position-absolute fw-bold"
                    style={{ fontSize: '0.88rem', color: timerColor }}
                  >
                    {timeLeft}s
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="gold-sweep-line mb-4" />

        {/* ==================== 1. LOBBY SCREEN ==================== */}
        {gameState === 'lobby' && (
          <div className="text-center py-3 px-2">
            {/* MODE SELECTOR TABS */}
            <div className="d-inline-flex p-1 rounded-pill mb-4" style={{ background: 'rgba(15,23,42,0.9)', border: '1px solid rgba(56,189,248,0.4)' }}>
              <button
                onClick={() => setGameMode('algebra')}
                className="btn rounded-pill px-4 py-2 fw-bold"
                style={{
                  background: gameMode === 'algebra' ? 'linear-gradient(90deg, #ec4899, #8b5cf6)' : 'transparent',
                  color: '#fff'
                }}
              >
                🧩 Emoji Algebra
              </button>
              <button
                onClick={() => setGameMode('arithmetic')}
                className="btn rounded-pill px-4 py-2 fw-bold"
                style={{
                  background: gameMode === 'arithmetic' ? 'linear-gradient(90deg, #38bdf8, #2563eb)' : 'transparent',
                  color: '#fff'
                }}
              >
                ⚡ Arithmetic Blitz
              </button>
            </div>

            {gameMode === 'algebra' ? (
              <>
                <h2 className="fw-bold mb-2" style={{ color: '#f472b6' }}>
                  Crack the Emoji Variables!
                </h2>
                <p className="text-light opacity-75 mx-auto mb-4" style={{ maxWidth: '560px' }}>
                  Deduce the hidden numerical value of each emoji symbol. Advance from single equations to 3-variable simultaneous systems!
                </p>

                {/* ALGEBRA LEVEL CARDS (1, 2, 3 UNKNOWNS) */}
                <div className="row g-3 justify-content-center mx-auto mb-4" style={{ maxWidth: '780px' }}>
                  {[
                    {
                      lvl: 1,
                      title: 'LEVEL 1 • 1 UNKNOWN',
                      preview: '2🍎 + 5 = 17  ➔  🍎 = ?',
                      desc: '1 Equation • Linear balance',
                      time: '75s'
                    },
                    {
                      lvl: 2,
                      title: 'LEVEL 2 • 2 UNKNOWNS',
                      preview: '🍎 + 🚀 = 14 | 🍎 − 🚀 = 4',
                      desc: '2 Simultaneous Equations',
                      time: '90s'
                    },
                    {
                      lvl: 3,
                      title: 'LEVEL 3 • 3 UNKNOWNS',
                      preview: '2💎 = 10 | 💎 + ⚡ = 9 | 💎 + ⚡ + 👑 = 15',
                      desc: '3 Simultaneous Equations',
                      time: '120s'
                    }
                  ].map((item) => {
                    const active = algebraLevel === item.lvl;
                    return (
                      <div className="col-md-4" key={item.lvl}>
                        <button
                          onClick={() => setAlgebraLevel(item.lvl)}
                          className="engine-btn btn w-100 h-100 text-start p-3 rounded-4 d-flex flex-column justify-content-between"
                          style={{
                            background: active
                              ? 'linear-gradient(145deg, rgba(236,72,153,0.35), rgba(56,189,248,0.25))'
                              : 'rgba(15, 23, 42, 0.78)',
                            border: active ? '2px solid #facc15' : '1px solid rgba(255,255,255,0.18)',
                            boxShadow: active ? '0 0 22px rgba(250, 204, 21, 0.35)' : 'none',
                            color: '#fff'
                          }}
                        >
                          <div>
                            <div className="d-flex justify-content-between align-items-center mb-2">
                              <span className="badge bg-warning text-dark fw-bold">{item.title}</span>
                              <small className="text-info fw-bold">⏱️ {item.time}</small>
                            </div>
                            <div
                              className="p-2 rounded-3 my-2 text-center fw-bold"
                              style={{
                                background: 'rgba(0,0,0,0.45)',
                                fontSize: '0.88rem',
                                color: '#fde047'
                              }}
                            >
                              {item.preview}
                            </div>
                          </div>
                          <small className="text-light opacity-75">{item.desc}</small>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <h2 className="fw-bold mb-2" style={{ color: '#38bdf8' }}>
                  60-Second Mental Arithmetic Blitz
                </h2>
                <p className="text-light opacity-75 mx-auto mb-4" style={{ maxWidth: '520px' }}>
                  Rapid-fire mental calculations under pressure. Build a 3x streak for bonus overdrive points!
                </p>

                <div className="d-flex justify-content-center gap-3 mb-4 flex-wrap">
                  {[
                    { id: 'easy', label: '🌱 Rookie (Easy)', desc: 'Fast warm-up sums' },
                    { id: 'medium', label: '⚡ Challenger (Medium)', desc: 'Classic 20–60 blitz' },
                    { id: 'hard', label: '🔥 Legend (Hard)', desc: 'Multi-step brackets' }
                  ].map((tier) => (
                    <button
                      key={tier.id}
                      onClick={() => setDifficulty(tier.id)}
                      className="engine-btn btn text-start p-3 rounded-4"
                      style={{
                        minWidth: '190px',
                        background:
                          difficulty === tier.id
                            ? 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)'
                            : 'rgba(15, 23, 42, 0.78)',
                        color: '#fff',
                        border: difficulty === tier.id ? '2px solid #facc15' : '1px solid rgba(255,255,255,0.2)'
                      }}
                    >
                      <div className="fw-bold">{tier.label}</div>
                      <small className="opacity-75">{tier.desc}</small>
                    </button>
                  ))}
                </div>
              </>
            )}

            <button
              onClick={startGame}
              className="engine-btn btn btn-lg rounded-pill px-5 py-3 fw-bold fs-4 text-dark"
              style={{
                background: 'linear-gradient(90deg, #facc15 0%, #38bdf8 100%)',
                border: '3px solid #fff',
                boxShadow: '0 6px 0 #090d16, 0 0 25px rgba(56, 189, 248, 0.5)'
              }}
            >
              🚀 LAUNCH MISSION
            </button>
          </div>
        )}

        {/* ==================== 2. ACTIVE GAMEPLAY ARENA ==================== */}
        {gameState === 'playing' && question && (
          <div className="mx-auto py-2" style={{ maxWidth: '680px' }}>
            {/* Telemetry Ticker Banner */}
            <div
              className="px-3 py-2 rounded-pill mb-3 text-center fw-bold small"
              style={{
                backgroundColor: 'rgba(236, 72, 153, 0.18)',
                border: '1px solid rgba(244, 114, 182, 0.5)',
                color: '#fbcfe8',
                letterSpacing: '0.5px'
              }}
            >
              {question.distractionText}
            </div>

            {/* Hit / Miss Feedback Banner */}
            {feedback && (
              <div
                className="text-center fw-bold rounded-pill py-2 px-4 mb-3 mx-auto"
                style={{
                  maxWidth: '460px',
                  background: feedback.type === 'hit' ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.28)',
                  border: `1px solid ${feedback.type === 'hit' ? '#4ade80' : '#f87171'}`,
                  color: feedback.type === 'hit' ? '#bbf7d0' : '#fecaca'
                }}
              >
                {feedback.text}
              </div>
            )}

            {/* HOLOGRAPHIC EQUATION VIEWPORT */}
            <div className="holo-stage p-4 p-md-5 rounded-4 text-center mb-4 position-relative">
              <span
                className="badge rounded-pill px-3 py-1 mb-3 text-uppercase"
                style={{ background: 'rgba(56, 189, 248, 0.2)', border: '1px solid #38bdf8', color: '#7dd3fc' }}
              >
                {question.complexity}
              </span>

              {question.mode === 'algebra' ? (
                <div>
                  {/* System of Equations Stack */}
                  <div className="d-flex flex-column gap-2 my-2">
                    {question.equations.map((eq, idx) => (
                      <div
                        key={idx}
                        className="py-2 px-3 rounded-3 mx-auto fw-bold"
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          borderLeft: '4px solid #facc15',
                          fontSize: question.level === 3 ? '1.65rem' : '2.1rem',
                          letterSpacing: '2px',
                          minWidth: '280px'
                        }}
                      >
                        {eq}
                      </div>
                    ))}
                  </div>

                  {/* Target Variable Prompt */}
                  <div
                    className="mt-4 pt-3 border-top border-secondary d-flex justify-content-center align-items-center gap-3"
                  >
                    <span className="text-uppercase fw-bold text-info" style={{ letterSpacing: '1px' }}>
                      SOLVE FOR:
                    </span>
                    <span className="emoji-pop" style={{ fontSize: '2.8rem' }}>
                      {question.targetEmoji}
                    </span>
                    <span className="fs-2 fw-bold text-warning">= ?</span>
                  </div>
                </div>
              ) : (
                <div
                  className="fw-bold text-white my-3"
                  style={{ fontSize: '3.6rem', letterSpacing: '3px', fontFamily: 'monospace' }}
                >
                  {question.expression} = ?
                </div>
              )}
            </div>

            {/* WEAPONIZED ANSWER INPUT BAR */}
            <form onSubmit={handleAnswerSubmit} className="d-flex gap-3">
              <div className="position-relative flex-grow-1">
                {question.mode === 'algebra' && (
                  <span
                    className="position-absolute top-50 translate-middle-y ms-3 fs-3"
                    style={{ pointerEvents: 'none' }}
                  >
                    {question.targetEmoji} =
                  </span>
                )}
                <input
                  ref={inputRef}
                  type="number"
                  className="form-control form-control-lg rounded-pill text-center fw-bold fs-2"
                  placeholder="?"
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  autoFocus
                  style={{
                    backgroundColor: '#0f172a',
                    color: '#facc15',
                    border: '3px solid #38bdf8',
                    boxShadow: 'inset 0 0 12px rgba(56, 189, 248, 0.35)'
                  }}
                />
              </div>

              <button
                type="submit"
                className="engine-btn btn btn-lg rounded-pill px-5 fw-bold fs-4 text-white"
                style={{
                  background: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)',
                  border: '2px solid #facc15',
                  boxShadow: '0 4px 15px rgba(236, 72, 153, 0.5)'
                }}
              >
                FIRE 🚀
              </button>
            </form>

            <div className="d-flex justify-content-between align-items-center mt-3 px-2 small text-light opacity-75">
              <span>
                Press <kbd className="bg-dark border border-secondary px-2 py-1 rounded">Enter</kbd> to fire
              </span>
              <button
                type="button"
                onClick={() => setGameState('lobby')}
                className="btn btn-sm btn-outline-secondary rounded-pill text-light"
              >
                Abort Mission
              </button>
            </div>
          </div>
        )}

        {/* ==================== 3. MISSION DEBRIEF / GAME OVER ==================== */}
        {gameState === 'gameover' && (
          <div className="text-center py-4 px-3">
            {/* Custom SVG Trophy / Shield Shatter Graphic */}
            <div className="mb-3">
              <svg width="96" height="96" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="rgba(250, 204, 21, 0.12)"
                  stroke={lives <= 0 ? '#ef4444' : '#facc15'}
                  strokeWidth="3"
                  strokeDasharray="8 4"
                />
                <text x="50%" y="55%" dominantBaseline="middle" textAnchor="middle" fontSize="46">
                  {lives <= 0 ? '💥' : '🏆'}
                </text>
              </svg>
            </div>

            <h2 className="fw-bold mb-1" style={{ color: '#facc15' }}>
              {lives <= 0 ? 'SHIELDS DEPLETED!' : 'MISSION COMPLETE!'}
            </h2>
            <p className="text-light opacity-75 mb-4">
              {saving
                ? '💾 Syncing telemetry to LearnMate SQLite database...'
                : '✅ Mission logged to Analytics Report!'}
            </p>

            <div className="row g-3 justify-content-center mx-auto mb-4" style={{ maxWidth: '620px' }}>
              <div className="col-4">
                <div className="hud-chip p-3 rounded-4 border-info">
                  <small className="text-info fw-bold d-block">FINAL SCORE</small>
                  <span className="fs-2 fw-bold text-white">{score}</span>
                </div>
              </div>
              <div className="col-4">
                <div className="hud-chip p-3 rounded-4 border-warning">
                  <small className="text-warning fw-bold d-block">MAX COMBO</small>
                  <span className="fs-2 fw-bold text-white">{bestStreak}x 🔥</span>
                </div>
              </div>
              <div className="col-4">
                <div className="hud-chip p-3 rounded-4 border-success">
                  <small className="text-success fw-bold d-block">XP EARNED</small>
                  <span className="fs-2 fw-bold text-white">+{score * 2} ⚡</span>
                </div>
              </div>
            </div>

            <div className="d-flex justify-content-center gap-3 flex-wrap">
              <button
                onClick={startGame}
                className="engine-btn btn btn-lg rounded-pill px-5 py-3 fw-bold fs-5 text-dark"
                style={{
                  background: 'linear-gradient(90deg, #facc15 0%, #fb923c 100%)',
                  border: '2px solid #fff'
                }}
              >
                🔄 Replay Level
              </button>
              <button
                onClick={() => setGameState('lobby')}
                className="engine-btn btn btn-lg rounded-pill px-4 py-3 fw-bold fs-5 text-white"
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: '2px solid #38bdf8'
                }}
              >
                🎛️ Change Mode / Level
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}