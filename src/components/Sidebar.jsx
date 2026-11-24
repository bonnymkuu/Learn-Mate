import React, { useState, useEffect } from 'react';

const NAV_ITEMS = [
  { id: 'dashboard', label: '📊 Dashboard' },
  { id: 'chats', label: '💬 Chat Arena' },
  { id: 'analytics', label: '📈 Analytics' },
  { id: 'exam', label: '📝 Exam Revision' },
  { id: 'challenge', label: '🎮 Quick Challenge' }, // <-- Added Arcade Game Tab
];

export default function Sidebar({ activeTab, setActiveTab }) {
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('learnmate_user');
      if (saved) {
        setUser(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Could not load user profile', e);
    }
  }, []);

  const handleNavClick = (id) => {
    setActiveTab(id);
    setIsOpen(false);
  };

  return (
    <>
      <div className="d-md-none d-flex justify-content-between align-items-center p-3 mb-3 rounded-4 glass-panel shadow-sm">
        <div className="d-flex align-items-center gap-2">
          <span className="fs-3">🦁</span>
          <h5 className="fw-bold font-fun text-dark mb-0">LearnMate</h5>
        </div>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="btn btn-dark rounded-pill px-4 fw-bold shadow-sm"
          style={{ border: '2px solid #facc15' }}
        >
          {isOpen ? '✕ Close Menu' : '☰ Menu'}
        </button>
      </div>

      <aside
        className={`col-md-3 col-lg-2 glass-sidebar p-4 d-flex flex-column justify-content-between min-vh-100 transition-all ${
          isOpen ? 'd-flex' : 'd-none d-md-flex'
        }`}
        style={{
          animation: isOpen ? 'fadeInSlide 0.25s ease-in-out' : 'none',
          zIndex: 1050,
        }}
      >
        <div>
          <div className="p-3 rounded-4 mb-4 text-white text-center shadow-inner" style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
            <div className="fs-1 mb-1">{user?.avatar || '🦁'}</div>
            <div className="fw-bold font-fun text-truncate" style={{ fontSize: '1.1rem' }}>
              {user?.display_name || 'Senior Scholar'}
            </div>
            <div className="badge bg-warning text-dark rounded-pill px-3 mt-1 fw-bold" style={{ fontSize: '0.75rem' }}>
              {user?.grade || 'Grade 10'} • {user?.xp || 150} XP
            </div>
          </div>

          <div className="d-none d-md-flex align-items-center gap-2 mb-4">
            <span className="fs-2 bounce-icon">🚀</span>
            <h4 className="fw-bold text-white mb-0 font-fun">LearnMate</h4>
          </div>

          <nav className="d-flex flex-column gap-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`nav-pill-btn rounded-pill px-3 py-2 text-start fw-bold ${
                  activeTab === item.id ? 'active' : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-3 rounded-4 text-center text-white mt-4" style={{ background: 'rgba(255,255,255,0.08)' }}>
          <small style={{ color: '#38bdf8' }}>🟢 KICD Offline Mode</small>
          <div className="small opacity-75 mt-1">v2.5 • Senior School</div>
        </div>
      </aside>
    </>
  );
}