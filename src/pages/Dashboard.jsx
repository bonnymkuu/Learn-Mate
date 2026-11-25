import React, { useState, useEffect } from 'react';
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

const YOUTUBE_LESSONS = [
  {
    title: '🇰🇪 KCSE Core Mathematics Revision - Calculus & Algebra',
    embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    icon: '📐',
  },
  {
    title: '🧬 Senior School Biology - Genetics & Cell Physiology',
    embedUrl: 'https://www.youtube.com/embed/5qap5aO4i9A',
    icon: '🧬',
  },
  {
    title: '⚡ Physics Paper 2 - Electromagnetism & Electronics',
    embedUrl: 'https://www.youtube.com/embed/aRRdRb0oVO0',
    icon: '⚡',
  },
  {
    title: '🧪 Chemistry - Organic Chemistry & Mole Concept',
    embedUrl: 'https://www.youtube.com/embed/RyETCOnbNfQ',
    icon: '🧪',
  },
  {
    title: '📐 Basic Mathematics - Natural numbers',
    embedUrl: 'https://www.youtube.com/embed/2ZijmWHCYF8',
    icon: '📐',
  },
];

function slugify(value = '') {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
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

  const [subjects, setSubjects] = useState(propCurriculum);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [recentSessions, setRecentSessions] = useState(propRecentChats);
  const [expandedCardId, setExpandedCardId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

const titleString = '🎓 CBC Senior School Academic Portal';
const introText =
  'Exploring the Kenyan CBC Senior School Framework: Master specialized concepts across the STEM Pathway and Social Sciences for national excellence.';

const [typedTitle, setTypedTitle] = useState('');
const [typedBody, setTypedBody] = useState('');

useEffect(() => {
  let cancelled = false;
  let activeTimer = null;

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

      // Pause before starting the next loop
      await sleep(2400);
    }
  };

  runLoop();

  return () => {
    cancelled = true;
    if (activeTimer) clearTimeout(activeTimer);
  };
}, []);

  // Sync Firebase Auth state & load user profile from Firestore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setRecentSessions([]);
        setAuthReady(true);
        return;
      }

      try {
        const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
        const data = userSnap.exists() ? userSnap.data() : {};
        const profile = {
          uid: fbUser.uid,
          email: fbUser.email || '',
          display_name:
            data.display_name ||
            fbUser.displayName ||
            (fbUser.email ? fbUser.email.split('@')[0] : 'Scholar'),
          grade: data.grade || 'Grade 10',
          avatar: data.avatar || '🦁',
          xp: data.xp ?? 150,
          streak: data.streak ?? 1,
        };
        setUser(profile);
        localStorage.setItem('learnmate_user', JSON.stringify(profile));
        if (profile.grade && selectedGrade !== profile.grade) {
          setSelectedGrade(profile.grade);
        }

        // Load recent study sessions for this user from Firestore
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

  // Load KICD subjects from Firestore whenever `selectedGrade` changes
  useEffect(() => {
    if (!user) return;
    let active = true;

    async function loadCurriculum() {
      setLoadingSubjects(true);
      try {
        const gradeId = slugify(selectedGrade || 'Grade 10');
        const snap = await getDocs(collection(db, 'kicd_curriculum', gradeId, 'subjects'));
        if (!active) return;

        const docs = snap.docs.map((d) => {
          const item = d.data();
          const nestedStrands = Array.isArray(item.strands) ? item.strands : [];
          // Flatten sub-strands while keeping both `strands` and `topics` compatible
          const flattenedTopics = nestedStrands.flatMap((s) =>
            Array.isArray(s.substrands) && s.substrands.length > 0 ? s.substrands : [s.strand]
          );
          return {
            id: d.id,
            grade: item.grade || selectedGrade,
            subject: item.subject,
            icon: item.icon || '📚',
            color: item.color || '#3b82f6',
            strands: nestedStrands,
            topics: item.topics || flattenedTopics,
          };
        });

        setSubjects(docs);
      } catch (err) {
        console.error('Error fetching curriculum from Firestore:', err);
        if (propCurriculum.length > 0) {
          setSubjects(propCurriculum);
        }
      } finally {
        if (active) setLoadingSubjects(false);
      }
    }

    loadCurriculum();
    return () => {
      active = false;
    };
  }, [user, selectedGrade]);

  const handleAuthSuccess = (loggedInUser) => {
    setUser(loggedInUser);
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
          grade: selectedGrade,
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
    const matchesGrade = !item.grade || item.grade === selectedGrade;
    const q = searchQuery.toLowerCase();
    const strandMatches = (item.strands || []).some(
      (s) =>
        (s.strand || '').toLowerCase().includes(q) ||
        (s.substrands || []).some((sub) => sub.toLowerCase().includes(q))
    );
    const topicMatches = (item.topics || []).some((t) => t.toLowerCase().includes(q));
    const matchesSearch = !q || (item.subject || '').toLowerCase().includes(q) || strandMatches || topicMatches;
    return matchesGrade && matchesSearch;
  });

  const toggleExpand = (id) => {
    setExpandedCardId(expandedCardId === id ? null : id);
  };

  return (
    <div className="d-flex flex-column min-vh-100 justify-content-between">
      <div>
        {/* Player HUD & Grade Level Selector */}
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
              <div className="d-flex align-items-center gap-2">
                <h2 className="fw-bold text-white font-fun mb-0">{user.display_name}</h2>
                <span className="badge bg-warning text-dark rounded-pill fw-bold">
                  ⚡ {user.xp ?? 150} XP
                </span>
              </div>
              <small className="text-light opacity-75">
                Registered Class: <strong>{user.grade}</strong> • Showing all {filteredSubjects.length} subjects
              </small>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="btn-group bg-white p-1 rounded-pill shadow">
              {['Grade 10', 'Grade 11', 'Grade 12'].map((grade) => (
                <button
                  key={grade}
                  onClick={() => {
                    setSelectedGrade(grade);
                    setExpandedCardId(null);
                  }}
                  className={`btn rounded-pill px-3 fw-bold ${
                    selectedGrade === grade ? 'btn-gradient text-white' : 'btn-light text-dark border-0'
                  }`}
                >
                  {grade}
                </button>
              ))}
            </div>

            <button
              onClick={handleLogout}
              className="btn btn-outline-light btn-sm rounded-pill px-3 fw-bold"
              title="Switch Player"
            >
              🚪 Switch Player
            </button>
          </div>
        </div>

        {/* TYPING ANIMATION BANNER */}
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

        {/* Progress Row */}
        <div className="row g-3 mb-4">
          <div className="col-md-3 col-6">
            <div className="glass-panel p-3 rounded-4">
              <small className="text-muted fw-bold">ACTIVE GRADE 🎓</small>
              <h4 className="fw-bold font-fun text-dark mb-0">{selectedGrade}</h4>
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
              <small className="text-muted fw-bold">PATHWAYS 🚀</small>
              <h4 className="fw-bold font-fun text-dark mb-0">STEM & Arts</h4>
            </div>
          </div>
        </div>

        <div className="row g-4 mb-5">
          {/* Vertically Scrollable Subject Cards */}
          <div className="col-lg-8">
            <div className="glass-panel p-4 rounded-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h4 className="fw-bold text-dark font-fun mb-0">
                  📚 {selectedGrade} Subjects ({filteredSubjects.length})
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
                  Loading {selectedGrade} KICD curriculum from Firebase...
                </div>
              ) : filteredSubjects.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  No subjects found for {selectedGrade}. Make sure curriculum data is uploaded to Firestore.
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
                          Array.isArray(s.substrands) && s.substrands.length > 0 ? s.substrands : [s.strand]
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
                                          style={{ borderLeft: `4px solid ${sub.color || '#3b82f6'}` }}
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
                                              onClick={() => handleLaunchTopic(sub, topic, 'chats')}
                                              className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-bold"
                                            >
                                              💬 AI Chat
                                            </button>
                                            <button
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
                                        onClick={() => handleLaunchTopic(sub, topic, 'chats')}
                                        className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-bold"
                                      >
                                        💬 AI Chat
                                      </button>
                                      <button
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

          {/* Recent Chats */}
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

        {/* HORIZONTAL EMBEDDED YOUTUBE VIDEO LESSONS */}
        <div className="glass-panel p-4 rounded-4 mb-5">
          <h4 className="fw-bold text-dark font-fun mb-3">📺 Featured Embedded YouTube Lessons</h4>
          <div className="d-flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin' }}>
            {YOUTUBE_LESSONS.map((video, idx) => (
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
                <small className="text-danger">▶ KICD Approved Video Lesson</small>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Professional Footer */}
      <footer className="text-center py-4 mt-auto border-top border-secondary text-white opacity-75 small">
        <p className="mb-1">
          🇰🇪 <strong>LearnMate AI</strong> — Official Kenya Competency-Based Curriculum (KICD) Senior School Companion.
        </p>
        <div>
          Empowering Grade 10, 11 & 12 Scholars with Cloud-First AI, KNEC Revision & Interactive Challenges.
        </div>
      </footer>
    </div>
  );
}
