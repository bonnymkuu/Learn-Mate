import React, { useState } from 'react';

const AVATARS = ['🦁', '🦅', '🐆', '🐘', '🦉', '🚀', '⚡', '🧠'];

export default function AuthCard({ onAuthSuccess, apiBase = 'http://127.0.0.1:8000' }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [grade, setGrade] = useState('Grade 10');
  const [avatar, setAvatar] = useState('🦁');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('username', username.trim().toLowerCase());
      formData.append('password', password);

      let endpoint = '/api/auth/login';
      if (mode === 'register') {
        endpoint = '/api/auth/register';
        formData.append('display_name', displayName.trim() || username);
        formData.append('grade', grade);
        formData.append('avatar', avatar);
      }

      const res = await fetch(`${apiBase}${endpoint}`, {
        method: 'POST',
        body: formData,
      });

      let data;
      try {
        data = await res.json();
      } catch (parseErr) {
        throw new Error(`Server returned invalid response (Status ${res.status})`);
      }

      if (!res.ok) {
        throw new Error(data.detail || 'Authentication failed');
      }

      // Persist user in localStorage so next visit remembers the player & grade
      localStorage.setItem('learnmate_user', JSON.stringify(data.user));
      onAuthSuccess(data.user);
    } catch (err) {
      console.error('Auth error:', err);
      setError(err.message === 'Failed to fetch' ? 'Cannot connect to backend server at ' + apiBase : err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="d-flex justify-content-center align-items-center py-4">
      <div
        className="p-4 p-md-5 rounded-4 shadow-lg text-white w-100"
        style={{
          maxWidth: '480px',
          background: 'linear-gradient(145deg, #1e1b4b 0%, #312e81 55%, #1e293b 100%)',
          border: '3px solid #facc15',
          boxShadow: '0 12px 0 #0f172a, 0 20px 40px rgba(0,0,0,0.45)',
        }}
      >
        {/* Game Quest Header */}
        <div className="text-center mb-4">
          <span
            className="badge rounded-pill px-3 py-2 mb-2 fw-bold text-dark"
            style={{ backgroundColor: '#facc15', letterSpacing: '1px' }}
          >
            🎮 PLAYER PORTAL • KICD QUEST
          </span>
          <h2 className="fw-bold font-fun mb-1" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
            {mode === 'login' ? 'Welcome Back, Scholar!' : 'Create Your Hero Profile'}
          </h2>
          <p className="small text-light opacity-75 mb-0">
            {mode === 'login'
              ? 'Enter your player handle to resume your quest & XP streak.'
              : 'Pick your avatar and Senior School grade to unlock your subjects!'}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div
          className="d-flex p-1 rounded-pill mb-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(255,255,255,0.15)' }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`btn w-50 rounded-pill fw-bold ${
              mode === 'login' ? 'text-dark' : 'text-light border-0'
            }`}
            style={mode === 'login' ? { backgroundColor: '#facc15' } : {}}
          >
            🔑 Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`btn w-50 rounded-pill fw-bold ${
              mode === 'register' ? 'text-dark' : 'text-light border-0'
            }`}
            style={mode === 'register' ? { backgroundColor: '#facc15' } : {}}
          >
            ✨ New Player
          </button>
        </div>

        {error && (
          <div className="alert alert-danger py-2 px-3 rounded-3 small fw-bold mb-3">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="d-grid gap-3">
          {mode === 'register' && (
            <>
              {/* Avatar Picker */}
              <div>
                <label className="form-label small fw-bold text-warning mb-1">CHOOSE AVATAR</label>
                <div className="d-flex justify-content-between gap-1 flex-wrap">
                  {AVATARS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setAvatar(icon)}
                      className="btn fs-4 rounded-3 p-1 px-2"
                      style={{
                        backgroundColor: avatar === icon ? '#facc15' : 'rgba(255,255,255,0.1)',
                        border: avatar === icon ? '2px solid #fff' : '2px solid transparent',
                        transform: avatar === icon ? 'scale(1.12)' : 'scale(1)',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
              </div>

              {/* Display Name */}
              <div>
                <label className="form-label small fw-bold text-warning mb-1">HERO / DISPLAY NAME</label>
                <input
                  type="text"
                  className="form-control rounded-3 bg-dark text-white border-secondary"
                  placeholder="e.g. Wanjiku Pro"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              {/* Grade Class Selection */}
              <div>
                <label className="form-label small fw-bold text-warning mb-1">
                  SELECT GRADE CLASS (UNLOCKS SUBJECTS)
                </label>
                <div className="row g-2">
                  {[
                    { g: 'Grade 10', count: '13 Subjects' },
                    { g: 'Grade 11', count: '17 Subjects' },
                    { g: 'Grade 12', count: '15 Subjects' },
                  ].map(({ g, count }) => (
                    <div className="col-4" key={g}>
                      <button
                        type="button"
                        onClick={() => setGrade(g)}
                        className="btn w-100 rounded-3 py-2 text-center"
                        style={{
                          backgroundColor: grade === g ? '#38bdf8' : 'rgba(15, 23, 42, 0.7)',
                          color: grade === g ? '#0f172a' : '#f8fafc',
                          border: grade === g ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                        }}
                      >
                        <div className="fw-bold small">{g}</div>
                        <div style={{ fontSize: '0.7rem', opacity: 0.85 }}>{count}</div>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Username */}
          <div>
            <label className="form-label small fw-bold text-warning mb-1">PLAYER HANDLE (USERNAME)</label>
            <input
              type="text"
              className="form-control rounded-3 bg-dark text-white border-secondary"
              placeholder="e.g. scholar_ke"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          {/* Password */}
          <div>
            <label className="form-label small fw-bold text-warning mb-1">SECRET PASSCODE</label>
            <input
              type="password"
              className="form-control rounded-3 bg-dark text-white border-secondary"
              placeholder="••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-lg rounded-pill fw-bold mt-2 text-dark"
            style={{
              background: 'linear-gradient(90deg, #facc15 0%, #fb923c 100%)',
              boxShadow: '0 5px 0 #b45309',
            }}
          >
            {loading
              ? '⏳ Loading Quest...'
              : mode === 'login'
              ? '🚀 Enter Arena'
              : `⚔️ Start ${grade} Quest (+150 XP)`}
          </button>
        </form>
      </div>
    </div>
  );
}