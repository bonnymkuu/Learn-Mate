
import React, { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { auth, db } from '../../firebase';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

function toDateObj(val) {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function Analytics() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('learnmate_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState('Grade 10');
  const [editAvatar, setEditAvatar] = useState('🦁');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setLoading(true);
      try {
        if (!fbUser) {
          setHistory([]);
          setLoading(false);
          return;
        }

        // 1. Fetch user profile from Firestore
        const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
        const uData = userSnap.exists() ? userSnap.data() : {};
        const profile = {
          uid: fbUser.uid,
          email: fbUser.email || '',
          display_name:
            uData.display_name ||
            fbUser.displayName ||
            (fbUser.email ? fbUser.email.split('@')[0] : 'Senior Scholar'),
          grade: uData.grade || 'Grade 10',
          avatar: uData.avatar || '🦁',
          xp: uData.xp ?? 150,
          streak: uData.streak ?? 1,
        };
        setUser(profile);
        setEditName(profile.display_name);
        setEditGrade(profile.grade);
        setEditAvatar(profile.avatar);
        localStorage.setItem('learnmate_user', JSON.stringify(profile));

        // 2. Fetch real exam_results & assessment_results for this user
        const [examSnap, assessSnap] = await Promise.all([
          getDocs(query(collection(db, 'exam_results'), where('userId', '==', fbUser.uid))),
          getDocs(query(collection(db, 'assessment_results'), where('userId', '==', fbUser.uid))),
        ]);

        const examRecords = examSnap.docs.map((d) => {
          const r = d.data();
          const total = Number(r.total_marks || r.total || 1);
          const score = Number(r.score || 0);
          const dt = toDateObj(r.submitted_at || r.created_at || r.timestamp);
          return {
            id: d.id,
            subject: r.subject || 'Exam Paper',
            type: r.exam_type || 'Exam',
            topic: r.substrand || r.strand || r.topic || 'General Strand',
            grade: r.grade || profile.grade,
            score,
            total,
            xpEarned: Number(r.xp_earned ?? r.xpEarned ?? Math.max(10, score * 3)),
            dateObj: dt,
            timestamp: dt ? dt.toISOString() : null,
          };
        });

        const challengeRecords = assessSnap.docs.map((d) => {
          const r = d.data();
          const total = Number(r.total_marks || r.total || 1);
          const score = Number(r.score || 0);
          const dt = toDateObj(r.created_at || r.submitted_at || r.timestamp);
          return {
            id: d.id,
            subject: r.subject || 'Quick Challenge',
            type: r.assessment_type || 'Quick Challenge',
            topic: r.topic || 'Speed Arithmetic',
            grade: r.grade || profile.grade,
            score,
            total,
            xpEarned: Number(r.xp_earned ?? r.xpEarned ?? score * 5),
            dateObj: dt,
            timestamp: dt ? dt.toISOString() : null,
          };
        });

        const combined = [...examRecords, ...challengeRecords].sort((a, b) => {
          const tA = a.dateObj ? a.dateObj.getTime() : 0;
          const tB = b.dateObj ? b.dateObj.getTime() : 0;
          return tB - tA;
        });

        setHistory(combined);
      } catch (err) {
        console.error('Error loading Firestore analytics:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    const updated = {
      ...(user || {}),
      display_name: editName.trim() || 'Senior Scholar',
      grade: editGrade,
      avatar: editAvatar,
    };

    try {
      if (user?.uid) {
        await setDoc(
          doc(db, 'users', user.uid),
          {
            display_name: updated.display_name,
            grade: updated.grade,
            avatar: updated.avatar,
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
      }
      setUser(updated);
      localStorage.setItem('learnmate_user', JSON.stringify(updated));
      setIsEditingProfile(false);
    } catch (err) {
      console.error('Failed to update profile in Firestore:', err);
    } finally {
      setSavingProfile(false);
    }
  };

  // Compute Real Analytics strictly from Firestore history & user profile
  const totalAssessments = history.length;
  const baseXp = user?.xp ?? 150;
  const historyXp = history.reduce((acc, curr) => acc + (Number(curr.xpEarned) || 0), 0);
  const totalXpEarned = Math.max(baseXp, baseXp + historyXp - 150);

  const validTotals = history.filter((item) => item.total > 0);
  const avgScorePercentage =
    validTotals.length > 0
      ? Math.round(
          validTotals.reduce((acc, curr) => acc + (curr.score / curr.total) * 100, 0) /
            validTotals.length
        )
      : 0;

  // Subject mastery strictly from completed assessments
  const subjectMap = {};
  history.forEach((item) => {
    if (item.total <= 0) return;
    const subj = item.subject || 'General Studies';
    if (!subjectMap[subj]) subjectMap[subj] = { totalPct: 0, count: 0 };
    subjectMap[subj].totalPct += (item.score / item.total) * 100;
    subjectMap[subj].count += 1;
  });

  const subjectLabels = Object.keys(subjectMap);
  const subjectDataValues = subjectLabels.map((subj) =>
    Math.round(subjectMap[subj].totalPct / subjectMap[subj].count)
  );

  const subjectScores = {
    labels: subjectLabels,
    datasets: [
      {
        label: 'Subject Mastery %',
        data: subjectDataValues,
        backgroundColor: ['#38bdf8', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b', '#6366f1'],
        borderRadius: 10,
      },
    ],
  };

  // Real counts across Mon-Sun from timestamps
  const dayCounts = [0, 0, 0, 0, 0, 0, 0]; // Mon..Sun
  history.forEach((item) => {
    if (item.dateObj) {
      const jsDay = item.dateObj.getDay(); // 0=Sun .. 6=Sat
      const idx = jsDay === 0 ? 6 : jsDay - 1;
      dayCounts[idx] += 1;
    }
  });

  const weeklyData = {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    datasets: [
      {
        label: 'Assessments & Blitzes Completed',
        data: dayCounts,
        borderColor: '#ec4899',
        backgroundColor: 'rgba(236, 72, 153, 0.15)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const today = new Date();
  const currentMonthName = today.toLocaleString('default', { month: 'long' });
  const currentDayNum = today.getDate();
  const currentYear = today.getFullYear();

  return (
    <div>
      <h2 className="fw-bold text-white font-fun mb-4">📊 Learning Analytics & Performance Hub</h2>

      {!user && !loading && (
        <div className="alert alert-info rounded-4 mb-4">
          Sign in on the Dashboard to view your live Firestore exam and challenge analytics.
        </div>
      )}

      {/* TOP SUMMARY METRICS CARDS */}
      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <div className="glass-panel p-3 rounded-4 text-center">
            <small className="text-muted fw-bold">TOTAL ASSESSMENTS</small>
            <h3 className="fw-bold font-fun text-dark mb-0">{totalAssessments} Papers</h3>
          </div>
        </div>
        <div className="col-md-3">
          <div className="glass-panel p-3 rounded-4 text-center">
            <small className="text-muted fw-bold">AVERAGE SCORE</small>
            <h3 className="fw-bold font-fun text-success mb-0">{avgScorePercentage}%</h3>
          </div>
        </div>
        <div className="col-md-3">
          <div className="glass-panel p-3 rounded-4 text-center">
            <small className="text-muted fw-bold">TOTAL XP EARNED</small>
            <h3 className="fw-bold font-fun text-warning mb-0">⚡ {totalXpEarned} XP</h3>
          </div>
        </div>
        <div className="col-md-3">
          <div className="glass-panel p-3 rounded-4 text-center">
            <small className="text-muted fw-bold">KICD CURRICULUM</small>
            <h3 className="fw-bold font-fun text-primary mb-0">Active 🟢</h3>
          </div>
        </div>
      </div>

      <div className="row g-4 mb-4">
        {/* GRAPHS SECTION */}
        <div className="col-lg-7">
          <div className="glass-panel p-4 rounded-4 mb-4">
            <h5 className="fw-bold font-fun text-dark mb-3">Weekly Activity Trend 📈</h5>
            {totalAssessments > 0 ? (
              <Line data={weeklyData} options={{ responsive: true }} />
            ) : (
              <p className="text-muted small mb-0">
                Complete an exam or challenge to record weekly activity.
              </p>
            )}
          </div>

          <div className="glass-panel p-4 rounded-4">
            <h5 className="fw-bold font-fun text-dark mb-3">Subject Mastery & Competencies 🎯</h5>
            {subjectLabels.length > 0 ? (
              <Bar data={subjectScores} options={{ responsive: true }} />
            ) : (
              <p className="text-muted small mb-0">
                No subject scores recorded yet. Take a CAT, Full Exam, or Quick Challenge to build your mastery chart.
              </p>
            )}
          </div>
        </div>

        {/* PROFILE CARD & CALENDAR WIDGET */}
        <div className="col-lg-5 d-flex flex-column gap-4">
          <div className="glass-panel p-4 rounded-4 text-center position-relative">
            <div className="position-absolute top-0 end-0 p-3">
              <button
                onClick={() => setIsEditingProfile(!isEditingProfile)}
                className="btn btn-sm btn-dark rounded-pill px-3 fw-bold"
              >
                {isEditingProfile ? 'Cancel' : '✏️ Edit Profile'}
              </button>
            </div>

            <div className="display-3 mb-2">{user?.avatar || '🦁'}</div>
            <h4 className="fw-bold font-fun text-dark mb-1">
              {user?.display_name || 'Senior Scholar'}
            </h4>
            <div className="badge bg-warning text-dark rounded-pill px-3 py-1 fw-bold mb-3">
              {user?.grade || 'Grade 10'} • {totalXpEarned} XP
            </div>

            {isEditingProfile ? (
              <form onSubmit={handleSaveProfile} className="text-start mt-3 p-3 bg-white rounded-4 border">
                <div className="mb-2">
                  <label className="form-label small fw-bold">Display Name:</label>
                  <input
                    type="text"
                    className="form-control form-control-sm rounded-pill"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>
                <div className="mb-2">
                  <label className="form-label small fw-bold">Grade Level:</label>
                  <select
                    className="form-select form-select-sm rounded-pill"
                    value={editGrade}
                    onChange={(e) => setEditGrade(e.target.value)}
                  >
                    <option value="Grade 10">Grade 10</option>
                    <option value="Grade 11">Grade 11</option>
                    <option value="Grade 12">Grade 12</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-bold">Choose Avatar:</label>
                  <div className="d-flex gap-2 justify-content-center fs-4">
                    {['🦁', '🚀', '🧠', '⭐', '🦉', '🦊'].map((av) => (
                      <span
                        key={av}
                        role="button"
                        onClick={() => setEditAvatar(av)}
                        className={`p-1 rounded-circle ${editAvatar === av ? 'bg-warning' : ''}`}
                        style={{ cursor: 'pointer' }}
                      >
                        {av}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="btn btn-sm btn-gradient w-100 rounded-pill fw-bold"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes ✅'}
                </button>
              </form>
            ) : (
              <p className="text-muted small mb-0">
                Registered student under the Kenyan Competency-Based Curriculum (KICD) Senior School framework. Keep up the streak!
              </p>
            )}
          </div>

          {/* Calendar Card Widget */}
          <div className="glass-panel p-4 rounded-4 text-center">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h5 className="fw-bold font-fun text-dark mb-0">📅 Study Schedule</h5>
              <span className="badge bg-primary rounded-pill">
                {currentMonthName} {currentYear}
              </span>
            </div>
            <div
              className="p-4 rounded-4 text-white shadow-sm mb-2"
              style={{ background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)' }}
            >
              <div className="display-4 fw-bold font-fun">{currentDayNum}</div>
              <div className="fw-bold text-uppercase" style={{ fontSize: '0.85rem', letterSpacing: '1px' }}>
                {today.toLocaleString('default', { weekday: 'long' })}
              </div>
            </div>
            <small className="text-muted">📚 Daily KNEC Revision Target: Active & On Track</small>
          </div>
        </div>
      </div>

      {/* ASSESSMENT HISTORY TABLE */}
      <div className="glass-panel p-4 rounded-4 shadow-sm">
        <h5 className="fw-bold font-fun text-dark mb-3">📋 Assessment & Quick Challenge History</h5>
        {loading ? (
          <div className="text-center py-4 text-muted">
            <div className="spinner-border spinner-border-sm text-primary me-2" />
            Fetching your results from Firebase...
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-4 text-muted">
            No exam or quick challenge records found yet. Complete a paper in the Exam Revision or Quick Challenge tab to populate your analytics table!
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle">
              <thead className="table-dark rounded">
                <tr>
                  <th>Subject / Mode</th>
                  <th>Topic / Strand</th>
                  <th>Grade</th>
                  <th>Score</th>
                  <th>XP Earned</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map((record) => {
                  const percentage =
                    record.total > 0 ? Math.round((record.score / record.total) * 100) : 0;
                  const badgeColor =
                    percentage >= 70
                      ? 'bg-success'
                      : percentage >= 40
                      ? 'bg-warning text-dark'
                      : 'bg-danger';

                  return (
                    <tr key={record.id}>
                      <td className="fw-bold text-dark">
                        {record.subject} {record.type ? `(${record.type})` : ''}
                      </td>
                      <td>{record.topic || 'General Strand'}</td>
                      <td>
                        <span className="badge bg-secondary">{record.grade || user?.grade || 'Grade 10'}</span>
                      </td>
                      <td>
                        <span className={`badge ${badgeColor} px-2 py-1`}>
                          {record.score} / {record.total} ({percentage}%)
                        </span>
                      </td>
                      <td className="fw-bold text-warning">+{record.xpEarned} ⚡</td>
                      <td className="text-muted small">
                        {record.timestamp ? new Date(record.timestamp).toLocaleDateString() : 'Recent'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
