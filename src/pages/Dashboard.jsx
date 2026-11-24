import React, { useState, useEffect } from 'react';
import AuthCard from './AuthCard';

const YOUTUBE_LESSONS = [
  {
    title: '🇰🇪 KCSE Core Mathematics Revision - Calculus & Algebra',
    embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    icon: '📐'
  },
  {
    title: '🧬 Senior School Biology - Genetics & Cell Physiology',
    embedUrl: 'https://www.youtube.com/embed/5qap5aO4i9A',
    icon: '🧬'
  },
  {
    title: '⚡ Physics Paper 2 - Electromagnetism & Electronics',
    embedUrl: 'https://www.youtube.com/embed/aRRdRb0oVO0',
    icon: '⚡'
  },
  {
    title: '🧪 Chemistry - Organic Chemistry & Mole Concept',
    embedUrl: 'https://www.youtube.com/embed/RyETCOnbNfQ',
    icon: '🧪'
  },
  {
    title: '🧪 Basic Mathematics - Natural numbers',
    embedUrl: 'https://www.youtube.com/embed/2ZijmWHCYF8',
    icon: '📐'
  }
];

export default function Dashboard({
  curriculum,
  selectedGrade,
  setSelectedGrade,
  recentChats,
  onSelectChat,
  onLaunchTopic,
  apiBase = 'http://127.0.0.1:8000',
}) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('learnmate_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [expandedCardId, setExpandedCardId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Typing animation text state
  const introText = "Exploring the Kenyan CBC Senior School Framework: Master specialized concepts across the STEM Pathway and Social Sciences for national excellence.";
  const [typedTitle, setTypedTitle] = useState('');
  const [typedBody, setTypedBody] = useState('');

  useEffect(() => {
    let i = 0;
    const titleString = "🎓 CBC Senior School Academic Portal";
    const titleInterval = setInterval(() => {
      if (i <= titleString.length) {
        setTypedTitle(titleString.slice(0, i));
        i++;
      } else {
        clearInterval(titleInterval);
      }
    }, 45);

    let j = 0;
    const bodyInterval = setInterval(() => {
      if (j <= introText.length) {
        setTypedBody(introText.slice(0, j));
        j++;
      } else {
        clearInterval(bodyInterval);
      }
    }, 20);

    return () => {
      clearInterval(titleInterval);
      clearInterval(bodyInterval);
    };
  }, []);

  useEffect(() => {
    if (user && user.grade && selectedGrade !== user.grade) {
      setSelectedGrade(user.grade);
    }
  }, [user]);

  const handleAuthSuccess = (loggedInUser) => {
    setUser(loggedInUser);
    setSelectedGrade(loggedInUser.grade);
    setExpandedCardId(null);
  };

  const handleLogout = () => {
    localStorage.removeItem('learnmate_user');
    setUser(null);
  };

  const handleLaunchTopic = async (subjectObj, topic, mode) => {
    const sessionId = `session_${Date.now()}`;
    const initialTitle = topic.slice(0, 30) + '...';
    
    const formData = new URLSearchParams();
    formData.append('session_id', sessionId);
    formData.append('title', initialTitle);
    formData.append('subject', subjectObj.subject);

    await fetch(`${apiBase}/api/sessions/create`, {
      method: 'POST',
      body: formData
    });

    if (mode === 'chats') {
      onLaunchTopic(subjectObj, topic, 'chats', sessionId);
    } else {
      onLaunchTopic(subjectObj, topic, 'exam', sessionId);
    }
  };
  
  if (!user) {
    return <AuthCard onAuthSuccess={handleAuthSuccess} apiBase={apiBase} />;
  }

  const filteredSubjects = curriculum.filter(
    (item) =>
      item.grade === selectedGrade &&
      (item.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.topics.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase())))
  );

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
                animation: 'bounce 2s infinite'
              }}
            >
              {user.avatar || '🦁'}
            </div>
            <div>
              <div className="d-flex align-items-center gap-2">
                <h2 className="fw-bold text-white font-fun mb-0">{user.display_name}</h2>
                <span className="badge bg-warning text-dark rounded-pill fw-bold">
                  ⚡ {user.xp || 150} XP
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
        <div className="glass-panel p-4 rounded-4 mb-4 text-white" style={{ background: 'linear-gradient(135deg, rgba(30,27,75,0.85) 0%, rgba(67,56,202,0.85) 100%)' }}>
          <h3 className="fw-bold font-fun text-warning mb-2" style={{ minHeight: '35px' }}>
            {typedTitle}<span className="animate-pulse">|</span>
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

              {/* Vertically Scrollable Container */}
              <div
                className="d-grid gap-3 overflow-y-auto pe-2"
                style={{ maxHeight: '540px', scrollbarWidth: 'thin' }}
              >
                {filteredSubjects.map((sub) => {
                  const isExpanded = expandedCardId === sub.id;
                  
                  // Filter to show only Sub-strands (items containing 'Sub-strand' or 'Kiunzi')
                  // Falls back to all topics if sub-strands aren't explicitly labeled
                  const subStrands = sub.topics.filter(
                    (t) => t.includes('Sub-strand') || t.includes('Kiunzi') || t.includes('—')
                  );
                  const displayTopics = subStrands.length > 0 ? subStrands : sub.topics;

                  return (
                    <div
                      key={sub.id}
                      className="bg-white rounded-4 shadow-sm overflow-hidden transition-all"
                      style={{ borderLeft: `6px solid ${sub.color}` }}
                    >
                      <div
                        onClick={() => toggleExpand(sub.id)}
                        className="p-3 d-flex justify-content-between align-items-center"
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="d-flex align-items-center gap-3">
                          <span className="fs-2">{sub.icon}</span>
                          <div>
                            <h5 className="fw-bold mb-0 text-dark">{sub.subject}</h5>
                            <small className="text-muted">{displayTopics.length} Sub-strands available</small>
                          </div>
                        </div>
                        <span className="badge bg-light text-dark rounded-pill px-3 py-2">
                          {isExpanded ? 'Hide Sub-strands ▲' : 'Select Sub-strand ▼'}
                        </span>
                      </div>

                      {/* Sub-strand Selector Drawer */}
                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 bg-light border-top">
                          <small className="fw-bold text-uppercase text-primary d-block mb-2" style={{ letterSpacing: '0.5px' }}>
                            ✨ Select a Sub-strand to Launch Study Session:
                          </small>
                          <div className="d-grid gap-2">
                            {displayTopics.map((topic, i) => (
                              <div
                                key={i}
                                className="p-3 bg-white rounded-4 border shadow-sm d-flex flex-wrap justify-content-between align-items-center gap-2 position-relative"
                                style={{ borderLeft: `4px solid ${sub.color}` }}
                              >
                                <div className="d-flex align-items-center gap-2">
                                  <span className="badge bg-dark rounded-circle p-2" style={{ fontSize: '0.7rem' }}>{i + 1}</span>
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
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Chats (Scrollable with max height) */}
          <div className="col-lg-4 d-flex flex-column gap-4">
            <div className="glass-panel p-4 rounded-4">
              <h4 className="fw-bold text-dark font-fun mb-3">🕒 Recent Chats</h4>
              {recentChats.length === 0 ? (
                <p className="text-muted small">Expand any subject on the left and click "AI Chat" to begin!</p>
              ) : (
                <div
                  className="d-grid gap-2 overflow-y-auto pe-1"
                  style={{ maxHeight: '420px' }}
                >
                  {recentChats.map((chat) => (
                    <div
                      key={chat.id}
                      onClick={() => onSelectChat(chat.id)}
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
          <div
            className="d-flex gap-3 overflow-x-auto pb-2"
            style={{ scrollbarWidth: 'thin' }}
          >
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
        <p className="mb-1">🇰🇪 <strong>LearnMate AI</strong> — Official Kenya Competency-Based Curriculum (KICD) Senior School Companion.</p>
        <div>Empowering Grade 10, 11 & 12 Scholars with Offline-First AI, KNEC Revision & Interactive Challenges.</div>
      </footer>
    </div>
  );
}