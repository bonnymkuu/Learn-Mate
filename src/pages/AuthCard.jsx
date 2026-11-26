import React, { useState, useEffect } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider } from '../../firebase';

const AVATARS = ['🦁', '🦅', '🐆', '🐘', '🦉', '🚀', '⚡', '🧠'];

const COUNTRY_CONFIG = {
  Kenya: {
    code: 'KE',
    flag: '🇰🇪',
    curriculum: 'CBC',
    label: 'Kenya (CBC)',
    grades: ['Grade 10', 'Grade 11', 'Grade 12'],
  },
  'South Africa': {
    code: 'ZA',
    flag: '🇿🇦',
    curriculum: 'CAPS',
    label: 'South Africa (CAPS)',
    grades: ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
  },
};

export default function AuthCard({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('Kenya');
  const [grade, setGrade] = useState('Grade 10');
  const [avatar, setAvatar] = useState('🦁');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const availableGrades = COUNTRY_CONFIG[country]?.grades || ['Grade 10', 'Grade 11', 'Grade 12'];

  useEffect(() => {
    if (!availableGrades.includes(grade)) {
      setGrade(availableGrades[0]);
    }
  }, [country, availableGrades, grade]);

  const buildOrFetchProfile = async (firebaseUser, overrides = {}) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const existing = snap.data();
      const resolvedCountry =
        overrides.country || existing.country || (existing.curriculum === 'CAPS' ? 'South Africa' : 'Kenya');
      const resolvedCurriculum =
        COUNTRY_CONFIG[resolvedCountry]?.curriculum ||
        overrides.curriculum ||
        existing.curriculum ||
        'CBC';
      const countryGrades = COUNTRY_CONFIG[resolvedCountry]?.grades || ['Grade 10', 'Grade 11', 'Grade 12'];
      const candidateGrade = overrides.grade || existing.grade || countryGrades[0];
      const resolvedGrade = countryGrades.includes(candidateGrade) ? candidateGrade : countryGrades[0];

      const profile = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        display_name:
          overrides.displayName ||
          existing.display_name ||
          firebaseUser.displayName ||
          'Scholar',
        country: resolvedCountry,
        curriculum: resolvedCurriculum,
        grade: resolvedGrade,
        avatar: overrides.avatar || existing.avatar || '🦁',
        xp: existing.xp ?? 150,
        streak: existing.streak ?? 1,
      };

      await setDoc(
        userRef,
        {
          display_name: profile.display_name,
          country: profile.country,
          curriculum: profile.curriculum,
          grade: profile.grade,
          avatar: profile.avatar,
          last_login: serverTimestamp(),
        },
        { merge: true }
      );
      return profile;
    }

    const fallbackName =
      overrides.displayName ||
      firebaseUser.displayName ||
      (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Scholar');

    const resolvedCountry = overrides.country || country || 'Kenya';
    const resolvedCurriculum = COUNTRY_CONFIG[resolvedCountry]?.curriculum || 'CBC';
    const countryGrades = COUNTRY_CONFIG[resolvedCountry]?.grades || ['Grade 10', 'Grade 11', 'Grade 12'];
    const resolvedGrade = countryGrades.includes(overrides.grade || grade)
      ? overrides.grade || grade
      : countryGrades[0];

    const newProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      display_name: fallbackName,
      country: resolvedCountry,
      curriculum: resolvedCurriculum,
      grade: resolvedGrade,
      avatar: overrides.avatar || avatar || '🦁',
      xp: 150,
      streak: 1,
      created_at: serverTimestamp(),
      last_login: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    return newProfile;
  };

  const formatAuthError = (err) => {
    const code = err?.code || '';
    if (code === 'auth/email-already-in-use') {
      return 'That email is already registered. Try logging in instead.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Invalid email or password.';
    }
    if (code === 'auth/weak-password') {
      return 'Password should be at least 6 characters.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google sign-in popup was closed before finishing.';
    }
    return err?.message || 'Authentication failed.';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      let cred;

      if (mode === 'register') {
        cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const cleanName = displayName.trim() || cleanEmail.split('@')[0];
        await updateProfile(cred.user, { displayName: cleanName });
      } else {
        cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      }

      const profile = await buildOrFetchProfile(cred.user, {
        displayName: mode === 'register' ? displayName.trim() : undefined,
        country: mode === 'register' ? country : undefined,
        curriculum: mode === 'register' ? COUNTRY_CONFIG[country]?.curriculum : undefined,
        grade: mode === 'register' ? grade : undefined,
        avatar: mode === 'register' ? avatar : undefined,
      });

      localStorage.setItem('learnmate_user', JSON.stringify(profile));
      onAuthSuccess(profile);
    } catch (err) {
      console.error('Email/Password auth error:', err);
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await buildOrFetchProfile(cred.user, {
        country: mode === 'register' ? country : undefined,
        curriculum: mode === 'register' ? COUNTRY_CONFIG[country]?.curriculum : undefined,
        grade: mode === 'register' ? grade : undefined,
        avatar: mode === 'register' ? avatar : undefined,
      });

      localStorage.setItem('learnmate_user', JSON.stringify(profile));
      onAuthSuccess(profile);
    } catch (err) {
      console.error('Google sign-in error:', err);
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="d-flex justify-content-center align-items-center py-4">
      <div
        className="p-4 p-md-5 rounded-4 shadow-lg text-white w-100"
        style={{
          maxWidth: '500px',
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
            🎮 PLAYER PORTAL • CBC & CAPS QUEST
          </span>
          <h2 className="fw-bold font-fun mb-1" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
            {mode === 'login' ? 'Welcome Back, Scholar!' : 'Create Your Hero Profile'}
          </h2>
          <p className="small text-light opacity-75 mb-0">
            {mode === 'login'
              ? 'Sign in with email or Google to load your country curriculum & XP streak.'
              : 'Pick your country (Kenya CBC or South Africa CAPS), avatar, and grade!'}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div
          className="d-flex p-1 rounded-pill mb-4"
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(255,255,255,0.15)',
          }}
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
              {/* Country Selection */}
              <div>
                <label className="form-label small fw-bold text-warning mb-1">
                  SELECT COUNTRY & CURRICULUM
                </label>
                <div className="row g-2">
                  {Object.entries(COUNTRY_CONFIG).map(([countryName, cfg]) => {
                    const active = country === countryName;
                    return (
                      <div className="col-6" key={countryName}>
                        <button
                          type="button"
                          onClick={() => setCountry(countryName)}
                          className="btn w-100 rounded-3 py-2 text-center"
                          style={{
                            backgroundColor: active ? '#facc15' : 'rgba(15, 23, 42, 0.7)',
                            color: active ? '#0f172a' : '#f8fafc',
                            border: active ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                          }}
                        >
                          <div className="fw-bold small">
                            {cfg.flag} {countryName}
                          </div>
                          <div style={{ fontSize: '0.72rem', opacity: 0.88 }}>
                            {cfg.curriculum} Curriculum
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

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
                  placeholder={country === 'South Africa' ? 'e.g. Thabo Pro' : 'e.g. Wanjiku Pro'}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              {/* Grade Class Selection */}
              <div>
                <label className="form-label small fw-bold text-warning mb-1">
                  SELECT GRADE CLASS ({COUNTRY_CONFIG[country]?.curriculum})
                </label>
                <div className="row g-2">
                  {availableGrades.map((g) => (
                    <div className={availableGrades.length > 3 ? 'col-4' : 'col-4'} key={g}>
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
                        <div style={{ fontSize: '0.68rem', opacity: 0.85 }}>
                          {COUNTRY_CONFIG[country]?.curriculum}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Email */}
          <div>
            <label className="form-label small fw-bold text-warning mb-1">EMAIL ADDRESS</label>
            <input
              type="email"
              className="form-control rounded-3 bg-dark text-white border-secondary"
              placeholder="e.g. scholar@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {/* Password */}
          <div>
            <label className="form-label small fw-bold text-warning mb-1">PASSWORD</label>
            <input
              type="password"
              className="form-control rounded-3 bg-dark text-white border-secondary"
              placeholder="••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="btn btn-lg rounded-pill fw-bold mt-2 text-dark"
            style={{
              background: 'linear-gradient(90deg, #facc15 0%, #fb923c 100%)',
              boxShadow: '0 5px 0 #b45309',
            }}
          >
            {loading
              ? '⏳ Connecting to Firebase...'
              : mode === 'login'
              ? '🚀 Enter Arena'
              : `⚔️ Start ${country} ${grade} Quest (+150 XP)`}
          </button>
        </form>

        {/* Divider */}
        <div className="d-flex align-items-center my-3">
          <hr className="flex-grow-1 border-secondary opacity-50 my-0" />
          <span className="px-3 small text-light opacity-75 fw-bold">OR</span>
          <hr className="flex-grow-1 border-secondary opacity-50 my-0" />
        </div>

        {/* Google Sign-In Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || googleLoading}
          className="btn btn-light w-100 rounded-pill py-2 fw-bold text-dark d-flex align-items-center justify-content-center gap-2 shadow-sm"
        >
          <span>🌐</span>
          <span>{googleLoading ? 'Signing in with Google...' : 'Continue with Google'}</span>
        </button>
      </div>
    </div>
  );
}