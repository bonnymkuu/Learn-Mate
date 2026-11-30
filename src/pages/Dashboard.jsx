import React, { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import AuthCard from './AuthCard';

const COUNTRY_META = {
  Kenya: {
    country: 'Kenya',
    flag: '🇰🇪',
    curriculum: 'CBC',
    collectionRoot: 'kicd_curriculum',
    grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
    bannerTitle: '🎓 CBC Senior School Academic Portal',
    bannerIntro:
      'Exploring the Kenyan CBC Senior School Framework: Master specialized concepts across STEM, Social Sciences, and Languages.',
    badgeLabel: 'KICD Approved',
    footerText:
      'LearnMate AI — Official Kenya Competency-Based Curriculum (KICD / CBC) Senior School Companion.',
    footerSub:
      'Empowering Grade 10, 11 & 12 Scholars with AI Tutoring, Revision & Interactive Quizzes.',
  },
  'South Africa': {
    country: 'South Africa',
    flag: '🇿🇦',
    curriculum: 'CAPS',
    collectionRoot: 'caps_curriculum',
    grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
    bannerTitle: '🎓 South Africa CAPS Academic Portal',
    bannerIntro:
      'Exploring the South African CAPS Framework across Senior Phase and FET (NSC): Master Mathematics, Sciences, Commerce, Humanities, and IT.',
    badgeLabel: 'DBE / CAPS Aligned',
    footerText:
      'LearnMate AI — South Africa Curriculum and Assessment Policy Statement (CAPS) Companion.',
    footerSub:
      'Supporting Senior Phase & FET Scholars across Mathematics, Sciences, Commerce, Humanities & IT.',
  },
};

const YOUTUBE_LESSONS_BY_COUNTRY = {
  Kenya: [
    {
      title: '🇰🇪 CBC / KCSE Core Mathematics Revision - Calculus & Algebra',
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      icon: '📐',
    },
    {
      title: '🧬 Senior School Biology - Genetics & Cell Physiology',
      embedUrl: 'https://www.youtube.com/embed/5qap5aO4i9A',
      icon: '🧬',
    },
    {
      title: '⚡ Physics - Electromagnetism & Electronics',
      embedUrl: 'https://www.youtube.com/embed/aRRdRb0oVO0',
      icon: '⚡',
    },
    {
      title: '🧪 Chemistry - Organic Chemistry & Mole Concept',
      embedUrl: 'https://www.youtube.com/embed/RyETCOnbNfQ',
      icon: '🧪',
    },
    {
      title: '📐 Mathematics - Numbers & Problem Solving',
      embedUrl: 'https://www.youtube.com/embed/2ZijmWHCYF8',
      icon: '📐',
    },
  ],
  'South Africa': [
    {
      title: '🇿🇦 CAPS Grade 12 Mathematics - Calculus & Functions',
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      icon: '📐',
    },
    {
      title: '🧬 CAPS Life Sciences - DNA, Genetics & Evolution',
      embedUrl: 'https://www.youtube.com/embed/5qap5aO4i9A',
      icon: '🧬',
    },
    {
      title: '⚛️ CAPS Physical Sciences - Newton’s Laws & Momentum',
      embedUrl: 'https://www.youtube.com/embed/aRRdRb0oVO0',
      icon: '⚛️',
    },
    {
      title: '📊 CAPS Accounting - Financial Statements & Ratios',
      embedUrl: 'https://www.youtube.com/embed/RyETCOnbNfQ',
      icon: '📊',
    },
    {
      title: '🗺️ CAPS Geography - Climate, Geomorphology & GIS',
      embedUrl: 'https://www.youtube.com/embed/2ZijmWHCYF8',
      icon: '🗺️',
    },
  ],
};

function slugify(value = '') {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeCountry(rawCountry) {
  if (!rawCountry) return null;
  const cleaned = String(rawCountry).trim().toLowerCase();
  if (cleaned === 'south africa' || cleaned === 's.a' || cleaned === 'za' || cleaned === 'caps') {
    return 'South Africa';
  }
  if (cleaned === 'kenya' || cleaned === 'ke' || cleaned === 'cbc' || cleaned === 'kicd') {
    return 'Kenya';
  }
  return null;
}

export default function Dashboard({
  curriculum: propCurriculum = [],
  selectedGrade,
  setSelectedGrade,
  recentChats: propRecentChats = [],
  onSelectChat,
  onLaunchTopic,
}) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('learnmate_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authReady, setAuthReady] = useState(false);

  const [needsCountryDialog, setNeedsCountryDialog] = useState(false);
  const [dialogCountry, setDialogCountry] = useState('Kenya');
  const [dialogGrade, setDialogGrade] = useState('Grade 10');
  const [savingCountry, setSavingCountry] = useState(false);
  const [dialogError, setDialogError] = useState('');

  const [subjects, setSubjects] = useState([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [curriculumError, setCurriculumError] = useState('');
  const [recentSessions, setRecentSessions] = useState(propRecentChats);
  const [expandedCardId, setExpandedCardId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const activeCountry = normalizeCountry(user?.country) || 'Kenya';
  const countryMeta = COUNTRY_META[activeCountry];
  const gradeOptions = countryMeta.grades;
  const effectiveGrade = gradeOptions.includes(selectedGrade) ? selectedGrade : gradeOptions[0];
  const gradeId = slugify(effectiveGrade);
  const targetFirestorePath = `${countryMeta.collectionRoot}/${gradeId}/subjects`;
  const youtubeLessons =
    YOUTUBE_LESSONS_BY_COUNTRY[activeCountry] || YOUTUBE_LESSONS_BY_COUNTRY.Kenya;

  const [typedTitle, setTypedTitle] = useState('');
  const [typedBody, setTypedBody] = useState('');

  useEffect(() => {
    let cancelled = false;
    let activeTimer = null;

    const titleString = countryMeta.bannerTitle;
    const introText = countryMeta.bannerIntro;

    const sleep = (ms) =>
      new Promise((resolve) => {
        activeTimer = setTimeout(resolve, ms);
      });

    const typeText = async (fullText, setter, speedMs) => {
      for (let idx = 0; idx <= fullText.length; idx++) {
        if (cancelled) return;
        setter(fullText.slice(0, idx));
        await sleep(speedMs);
      }
    };

    const runLoop = async () => {
      while (!cancelled) {
        setTypedTitle('');
        setTypedBody('');

        await typeText(titleString, setTypedTitle, 45);
        if (cancelled) return;

        await sleep(250);
        if (cancelled) return;

        await typeText(introText, setTypedBody, 20);
        if (cancelled) return;

        await sleep(2400);
      }
    };

    runLoop();

    return () => {
      cancelled = true;
      if (activeTimer) clearTimeout(activeTimer);
    };
  }, [activeCountry, countryMeta.bannerTitle, countryMeta.bannerIntro]);

  useEffect(() => {
    const validForDialog =
      COUNTRY_META[dialogCountry]?.grades || ['Grade 10', 'Grade 11', 'Grade 12'];
    if (!validForDialog.includes(dialogGrade)) {
      setDialogGrade(validForDialog[0]);
    }
  }, [dialogCountry, dialogGrade]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setRecentSessions([]);
        setNeedsCountryDialog(false);
        setAuthReady(true);
        return;
      }

      try {
        const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
        const data = userSnap.exists() ? userSnap.data() : {};
        const explicitCountry = normalizeCountry(data.country);
        const missingCountry = !explicitCountry;

        const resolvedCountry = explicitCountry || 'Kenya';
        const resolvedCurriculum = COUNTRY_META[resolvedCountry].curriculum;
        const validGrades = COUNTRY_META[resolvedCountry].grades;
        const resolvedGrade = validGrades.includes(data.grade) ? data.grade : validGrades[0];

        const profile = {
          uid: fbUser.uid,
          email: fbUser.email || '',
          display_name:
            data.display_name ||
            fbUser.displayName ||
            (fbUser.email ? fbUser.email.split('@')[0] : 'Scholar'),
          country: explicitCountry || null,
          curriculum: resolvedCurriculum,
          grade: resolvedGrade,
          avatar: data.avatar || '🦁',
          xp: data.xp ?? 150,
          streak: data.streak ?? 1,
        };

        setUser(profile);
        localStorage.setItem('learnmate_user', JSON.stringify(profile));

        if (missingCountry) {
          setDialogCountry('Kenya');
          setDialogGrade(validGrades.includes(data.grade) ? data.grade : 'Grade 10');
          setNeedsCountryDialog(true);
        } else {
          setNeedsCountryDialog(false);
        }

        if (resolvedGrade && selectedGrade !== resolvedGrade) {
          setSelectedGrade(resolvedGrade);
        }

        const sessQuery = query(
          collection(db, 'users', fbUser.uid, 'sessions'),
          orderBy('updated_at', 'desc'),
          limit(20)
        );
        const sessSnap = await getDocs(sessQuery);
        const sessions = sessSnap.docs.map((d) => {
          const s = d.data();
          const ts = s.updated_at?.toDate ? s.updated_at.toDate().toLocaleString() : 'Recent';
          return {
            id: d.id,
            title: s.title || 'Study Session',
            subject: s.subject || 'General',
            updated_at: ts,
          };
        });
        setRecentSessions(sessions);
      } catch (err) {
        console.error('Error loading user profile/sessions from Firestore:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const loadCurriculum = useCallback(async () => {
    if (!user) return;
    setLoadingSubjects(true);
    setCurriculumError('');

    try {
      const snap = await getDocs(
        collection(db, countryMeta.collectionRoot, gradeId, 'subjects')
      );

      const docs = snap.docs.map((d) => {
        const item = d.data();
        const nestedStrands = Array.isArray(item.strands) ? item.strands : [];
        const flattenedTopics = nestedStrands.flatMap((s) =>
          Array.isArray(s.substrands) && s.substrands.length > 0 ? s.substrands : [s.strand]
        );
        return {
          id: d.id,
          country: item.country || activeCountry,
          curriculum: item.curriculum || countryMeta.curriculum,
          grade: item.grade || effectiveGrade,
          subject: item.subject || d.id,
          icon: item.icon || '📚',
          color: item.color || '#3b82f6',
          strands: nestedStrands,
          topics: item.topics || flattenedTopics,
        };
      });

      console.info(
        `[CAPS/CBC Loader] Path="${targetFirestorePath}" -> ${docs.length} docs`
      );
      setSubjects(docs);
    } catch (err) {
      console.error(`[CAPS/CBC Loader] Error reading "${targetFirestorePath}":`, err);
      setCurriculumError(err?.message || 'Failed to read curriculum from Firestore.');
      setSubjects([]);
    } finally {
      setLoadingSubjects(false);
    }
  }, [
    user,
    countryMeta.collectionRoot,
    countryMeta.curriculum,
    gradeId,
    targetFirestorePath,
    activeCountry,
    effectiveGrade,
  ]);

  useEffect(() => {
    loadCurriculum();
  }, [loadCurriculum]);

  const handleSaveMissingCountry = async (e) => {
    e.preventDefault();
    if (!user?.uid) return;
    setSavingCountry(true);
    setDialogError('');

    const chosenMeta = COUNTRY_META[dialogCountry] || COUNTRY_META.Kenya;
    const validGrades = chosenMeta.grades;
    const chosenGrade = validGrades.includes(dialogGrade) ? dialogGrade : validGrades[0];

    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          country: dialogCountry,
          curriculum: chosenMeta.curriculum,
          grade: chosenGrade,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );

      const updatedProfile = {
        ...user,
        country: dialogCountry,
        curriculum: chosenMeta.curriculum,
        grade: chosenGrade,
      };
      setUser(updatedProfile);
      setSelectedGrade(chosenGrade);
      setExpandedCardId(null);
      localStorage.setItem('learnmate_user', JSON.stringify(updatedProfile));
      setNeedsCountryDialog(false);
    } catch (err) {
      console.error('Failed to update user country profile:', err);
      setDialogError('Could not save your country selection. Please try again.');
    } finally {
      setSavingCountry(false);
    }
  };

  const handleAuthSuccess = (loggedInUser) => {
    setUser(loggedInUser);
    const hasCountry = Boolean(normalizeCountry(loggedInUser?.country));
    if (!hasCountry) {
      setDialogCountry('Kenya');
      setDialogGrade(loggedInUser?.grade || 'Grade 10');
      setNeedsCountryDialog(true);
    } else {
      setNeedsCountryDialog(false);
    }
    if (loggedInUser?.grade) {
      setSelectedGrade(loggedInUser.grade);
    }
    setExpandedCardId(null);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
    localStorage.removeItem('learnmate_user');
    setNeedsCountryDialog(false);
    setUser(null);
  };

  const handleLaunchTopic = async (subjectObj, topic, mode) => {
    const sessionId = `session_${Date.now()}`;
    const initialTitle = topic.length > 35 ? `${topic.slice(0, 35)}...` : topic;

    if (user?.uid) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'sessions', sessionId), {
          title: initialTitle,
          subject: subjectObj.subject,
          country: activeCountry,
          curriculum: countryMeta.curriculum,
          grade: effectiveGrade,
          topic,
          updated_at: serverTimestamp(),
        });
        setRecentSessions((prev) => [
          { id: sessionId, title: initialTitle, subject: subjectObj.subject, updated_at: 'Just now' },
          ...prev,
        ]);
      } catch (err) {
        console.error('Failed to create session in Firestore:', err);
      }
    }

    if (onLaunchTopic) {
      onLaunchTopic(subjectObj, topic, mode === 'chats' ? 'chats' : 'exam', sessionId);
    }
  };

  if (!authReady && !user) {
    return (
      <div className="d-flex justify-content-center align-items-center py-5 text-white">
        <div className="spinner-border text-warning me-2" role="status" />
        <span className="fw-bold">Loading Player Portal...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthCard onAuthSuccess={handleAuthSuccess} />;
  }

  const displayedRecentChats = recentSessions.length > 0 ? recentSessions : propRecentChats;

  const filteredSubjects = subjects.filter((item) => {
    const q = searchQuery.toLowerCase();
    const strandMatches = (item.strands || []).some(
      (s) =>
        (s.strand || '').toLowerCase().includes(q) ||
        (s.substrands || []).some((sub) => sub.toLowerCase().includes(q))
    );
    const topicMatches = (item.topics || []).some((t) => t.toLowerCase().includes(q));
    return !q || (item.subject || '').toLowerCase().includes(q) || strandMatches || topicMatches;
  });

  const toggleExpand = (id) => {
    setExpandedCardId(expandedCardId === id ? null : id);
  };

  return (
    <div className="d-flex flex-column min-vh-100 justify-content-between position-relative">
      {needsCountryDialog && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-center align-items-center p-3"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.78)', zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="countryAlertTitle"
        >
          <div
            className="p-4 p-md-5 rounded-4 shadow-lg text-white w-100"
            style={{
              maxWidth: '460px',
              background: 'linear-gradient(145deg, #1e1b4b 0%, #312e81 60%, #1e293b 100%)',
              border: '3px solid #facc15',
            }}
          >
            <div className="text-center mb-3">
              <span className="badge bg-warning text-dark rounded-pill px-3 py-2 fw-bold mb-2">
                ⚠️ PROFILE UPDATE REQUIRED
              </span>
              <h4 id="countryAlertTitle" className="fw-bold font-fun mb-1">
                Select Your Country & Curriculum
              </h4>
              <p className="small text-light opacity-75 mb-0">
                Your profile does not have a country set yet. Choose Kenya (CBC) or South Africa (CAPS) to load your subjects.
              </p>
            </div>

            {dialogError && (
              <div className="alert alert-danger py-2 px-3 rounded-3 small fw-bold mb-3">
                {dialogError}
              </div>
            )}

            <form onSubmit={handleSaveMissingCountry} className="d-grid gap-3">
              <div className="row g-2">
                {Object.entries(COUNTRY_META).map(([cName, cfg]) => {
                  const selected = dialogCountry === cName;
                  return (
                    <div className="col-6" key={cName}>
                      <button
                        type="button"
                        onClick={() => setDialogCountry(cName)}
                        className="btn w-100 rounded-3 py-3 text-center"
                        style={{
                          backgroundColor: selected ? '#facc15' : 'rgba(15, 23, 42, 0.75)',
                          color: selected ? '#0f172a' : '#f8fafc',
                          border: selected ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                        }}
                      >
                        <div className="fw-bold">
                          {cfg.flag} {cName}
                        </div>
                        <div className="small opacity-85">{cfg.curriculum} Curriculum</div>
                      </button>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="form-label small fw-bold text-warning mb-1">
                  SELECT GRADE ({COUNTRY_META[dialogCountry]?.curriculum})
                </label>
                <select
                  className="form-select rounded-3 bg-dark text-white border-secondary"
                  value={dialogGrade}
                  onChange={(e) => setDialogGrade(e.target.value)}
                >
                  {(COUNTRY_META[dialogCountry]?.grades || ['Grade 10', 'Grade 11', 'Grade 12']).map(
                    (g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    )
                  )}
                </select>
              </div>

              <button
                type="submit"
                disabled={savingCountry}
                className="btn btn-lg rounded-pill fw-bold text-dark mt-1"
                style={{
                  background: 'linear-gradient(90deg, #facc15 0%, #fb923c 100%)',
                }}
              >
                {savingCountry ? '⏳ Saving Profile...' : '✅ Save Country & Load Subjects'}
              </button>
            </form>
          </div>
        </div>
      )}

      <div>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <div
              className="fs-1 d-flex align-items-center justify-content-center rounded-circle shadow"
              style={{
                width: '58px',
                height: '58px',
                background: 'linear-gradient(135deg, #facc15, #fb923c)',
                border: '3px solid #fff',
              }}
            >
              {user.avatar || '🦁'}
            </div>
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h2 className="fw-bold text-white font-fun mb-0">{user.display_name}</h2>
                <span className="badge bg-warning text-dark rounded-pill fw-bold">
                  ⚡ {user.xp ?? 150} XP
                </span>
                <span className="badge bg-info text-dark rounded-pill fw-bold">
                  {countryMeta.flag} {activeCountry} • {countryMeta.curriculum}
                </span>
              </div>
              <small className="text-light opacity-75">
                Registered Class: <strong>{effectiveGrade}</strong> ({countryMeta.curriculum}) • Showing{' '}
                {filteredSubjects.length} subjects
              </small>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="btn-group bg-white p-1 rounded-pill shadow flex-wrap">
              {gradeOptions.map((grade) => (
                <button
                  key={grade}
                  type="button"
                  onClick={() => {
                    setSelectedGrade(grade);
                    setExpandedCardId(null);
                  }}
                  className={`btn btn-sm rounded-pill px-3 fw-bold ${
                    effectiveGrade === grade ? 'btn-gradient text-white' : 'btn-light text-dark border-0'
                  }`}
                >
                  {grade}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-outline-light btn-sm rounded-pill px-3 fw-bold"
              title="Switch Player"
            >
              🚪 Switch Player
            </button>
          </div>
        </div>

        <div
          className="glass-panel p-4 rounded-4 mb-4 text-white"
          style={{
            background: 'linear-gradient(135deg, rgba(30,27,75,0.85) 0%, rgba(67,56,202,0.85) 100%)',
          }}
        >
          <h3 className="fw-bold font-fun text-warning mb-2" style={{ minHeight: '35px' }}>
            {typedTitle}
            <span>|</span>
          </h3>
          <p className="mb-0 text-light opacity-90 fs-6" style={{ minHeight: '48px', lineHeight: '1.5' }}>
            {typedBody}
          </p>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-md-3 col-6">
            <div className="glass-panel p-3 rounded-4">
              <small className="text-muted fw-bold">ACTIVE GRADE 🎓</small>
              <h4 className="fw-bold font-fun text-dark mb-0">{effectiveGrade}</h4>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="glass-panel p-3 rounded-4">
              <small className="text-muted fw-bold">SUBJECTS LOADED 📚</small>
              <h4 className="fw-bold font-fun text-dark mb-0">{filteredSubjects.length} Subjects</h4>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="glass-panel p-3 rounded-4">
              <small className="text-muted fw-bold">STUDY STREAK 🔥</small>
              <h4 className="fw-bold font-fun text-dark mb-0">{user.streak || 1} Days</h4>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="glass-panel p-3 rounded-4">
              <small className="text-muted fw-bold">CURRICULUM 🌍</small>
              <h4 className="fw-bold font-fun text-dark mb-0">
                {countryMeta.flag} {countryMeta.curriculum}
              </h4>
            </div>
          </div>
        </div>

        <div className="row g-4 mb-5">
          <div className="col-lg-8">
            <div className="glass-panel p-4 rounded-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h4 className="fw-bold text-dark font-fun mb-0">
                  📚 {effectiveGrade} {countryMeta.curriculum} Subjects ({filteredSubjects.length})
                </h4>
                <input
                  type="text"
                  className="form-control form-control-sm rounded-pill px-3"
                  style={{ maxWidth: '240px' }}
                  placeholder="🔍 Filter subjects..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {loadingSubjects ? (
                <div className="text-center py-5 text-muted">
                  <div className="spinner-border spinner-border-sm text-primary me-2" />
                  Loading {effectiveGrade} {countryMeta.curriculum} curriculum from Firebase...
                </div>
              ) : filteredSubjects.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  <div className="mb-2">
                    No subjects found for {effectiveGrade} in {activeCountry} ({countryMeta.curriculum}).
                  </div>
                  <div className="small mb-2">
                    Queried path: <code>{targetFirestorePath}</code> (Project: <code>{db.app.options.projectId}</code>)
                  </div>
                  {curriculumError && (
                    <div className="alert alert-warning py-2 px-3 small d-inline-block mb-3">
                      {curriculumError}
                    </div>
                  )}
                  <div>
                    <button
                      type="button"
                      onClick={loadCurriculum}
                      className="btn btn-sm btn-primary rounded-pill px-4 fw-bold"
                    >
                      🔄 Retry Loading from Firestore
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="d-grid gap-3 overflow-y-auto pe-2"
                  style={{ maxHeight: '540px', scrollbarWidth: 'thin' }}
                >
                  {filteredSubjects.map((sub) => {
                    const isExpanded = expandedCardId === sub.id;
                    const hasStrands = Array.isArray(sub.strands) && sub.strands.length > 0;
                    const displayTopics = hasStrands
                      ? sub.strands.flatMap((s) =>
                          Array.isArray(s.substrands) && s.substrands.length > 0
                            ? s.substrands
                            : [s.strand]
                        )
                      : sub.topics || [];

                    return (
                      <div
                        key={sub.id}
                        className="bg-white rounded-4 shadow-sm overflow-hidden"
                        style={{ borderLeft: `6px solid ${sub.color || '#3b82f6'}` }}
                      >
                        <div
                          onClick={() => toggleExpand(sub.id)}
                          className="p-3 d-flex justify-content-between align-items-center"
                          style={{ cursor: 'pointer' }}
                        >
                          <div className="d-flex align-items-center gap-3">
                            <span className="fs-2">{sub.icon || '📚'}</span>
                            <div>
                              <h5 className="fw-bold mb-0 text-dark">{sub.subject}</h5>
                              <small className="text-muted">
                                {hasStrands
                                  ? `${sub.strands.length} Strands • ${displayTopics.length} Sub-strands`
                                  : `${displayTopics.length} Topics available`}
                              </small>
                            </div>
                          </div>
                          <span className="badge bg-light text-dark rounded-pill px-3 py-2">
                            {isExpanded ? 'Hide Sub-strands ▲' : 'Select Sub-strand ▼'}
                          </span>
                        </div>

                        {isExpanded && (
                          <div className="px-3 pb-3 pt-2 bg-light border-top">
                            {hasStrands ? (
                              <div className="d-grid gap-3">
                                {sub.strands.map((strandGroup, sIdx) => (
                                  <div key={sIdx}>
                                    <div className="fw-bold small text-uppercase text-primary mb-2">
                                      {strandGroup.strand}
                                    </div>
                                    <div className="d-grid gap-2">
                                      {(strandGroup.substrands || []).map((topic, tIdx) => (
                                        <div
                                          key={tIdx}
                                          className="p-3 bg-white rounded-4 border shadow-sm d-flex flex-wrap justify-content-between align-items-center gap-2"
                                          style={{
                                            borderLeft: `4px solid ${sub.color || '#3b82f6'}`,
                                          }}
                                        >
                                          <div className="d-flex align-items-center gap-2">
                                            <span
                                              className="badge bg-dark rounded-circle p-2"
                                              style={{ fontSize: '0.7rem' }}
                                            >
                                              {tIdx + 1}
                                            </span>
                                            <span className="fw-bold text-dark">{topic}</span>
                                          </div>
                                          <div className="d-flex gap-2">
                                            <button
                                              type="button"
                                              onClick={() => handleLaunchTopic(sub, topic, 'chats')}
                                              className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-bold"
                                            >
                                              💬 AI Chat
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleLaunchTopic(sub, topic, 'exam')}
                                              className="btn btn-sm btn-gradient rounded-pill px-3 fw-bold"
                                            >
                                              📝 Quiz
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="d-grid gap-2">
                                {displayTopics.map((topic, i) => (
                                  <div
                                    key={i}
                                    className="p-3 bg-white rounded-4 border shadow-sm d-flex flex-wrap justify-content-between align-items-center gap-2"
                                    style={{ borderLeft: `4px solid ${sub.color || '#3b82f6'}` }}
                                  >
                                    <div className="d-flex align-items-center gap-2">
                                      <span
                                        className="badge bg-dark rounded-circle p-2"
                                        style={{ fontSize: '0.7rem' }}
                                      >
                                        {i + 1}
                                      </span>
                                      <span className="fw-bold text-dark">{topic}</span>
                                    </div>
                                    <div className="d-flex gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleLaunchTopic(sub, topic, 'chats')}
                                        className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-bold"
                                      >
                                        💬 AI Chat
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleLaunchTopic(sub, topic, 'exam')}
                                        className="btn btn-sm btn-gradient rounded-pill px-3 fw-bold"
                                      >
                                        📝 Quiz
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-4 d-flex flex-column gap-4">
            <div className="glass-panel p-4 rounded-4">
              <h4 className="fw-bold text-dark font-fun mb-3">🕒 Recent Chats</h4>
              {displayedRecentChats.length === 0 ? (
                <p className="text-muted small">
                  Expand any subject on the left and click "AI Chat" to begin!
                </p>
              ) : (
                <div className="d-grid gap-2 overflow-y-auto pe-1" style={{ maxHeight: '420px' }}>
                  {displayedRecentChats.map((chat) => (
                    <div
                      key={chat.id}
                      onClick={() => onSelectChat && onSelectChat(chat.id)}
                      className="p-3 bg-white rounded-4 shadow-sm hover-lift border"
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="fw-bold text-dark text-truncate">{chat.title}</div>
                      <small className="text-primary d-block">{chat.subject}</small>
                      <small className="text-muted">{chat.updated_at}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-4 mb-5">
          <h4 className="fw-bold text-dark font-fun mb-3">
            📺 Featured {countryMeta.curriculum} Video Lessons
          </h4>
          <div className="d-flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin' }}>
            {youtubeLessons.map((video, idx) => (
              <div
                key={idx}
                className="bg-white rounded-4 shadow-sm border p-2 flex-shrink-0"
                style={{ width: '300px' }}
              >
                <div className="ratio ratio-16x9 mb-2 rounded-3 overflow-hidden bg-dark">
                  <iframe
                    src={video.embedUrl}
                    title={video.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="rounded-3 border-0"
                  />
                </div>
                <div className="fw-bold small text-dark text-truncate mb-1">{video.title}</div>
                <small className="text-danger">▶ {countryMeta.badgeLabel} Video Lesson</small>
              </div>
            ))}
          </div>
        </div>
      </div>

      <footer className="text-center py-4 mt-auto border-top border-secondary text-white opacity-75 small">
        <p className="mb-1">
          {countryMeta.flag} <strong>{countryMeta.footerText}</strong>
        </p>
        <div>{countryMeta.footerSub}</div>
      </footer>
    </div>
  );
}