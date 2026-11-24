import React, { useState, useEffect } from 'react';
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
import MathText from '../components/MathText';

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

export default function Analytics() {
  const [history, setHistory] = useState([]);
  const [user, setUser] = useState({
    display_name: 'Senior Scholar',
    grade: 'Grade 10',
    avatar: '🦁',
    xp: 150
  });
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState('Grade 10');
  const [editAvatar, setEditAvatar] = useState('🦁');

  // Load exam/challenge history & user profile from localStorage on mount
  useEffect(() => {
    try {
      const savedHistory = JSON.parse(localStorage.getItem('learnmate_exam_history') || '[]');
      setHistory(savedHistory);

      const savedUser = localStorage.getItem('learnmate_user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
        setEditName(parsed.display_name || '');
        setEditGrade(parsed.grade || 'Grade 10');
        setEditAvatar(parsed.avatar || '🦁');
      }
    } catch (e) {
      console.error('Error loading analytics data:', e);
    }
  }, []);

  // Save profile updates
  const handleSaveProfile = (e) => {
    e.preventDefault();
    const updated = {
      ...user,
      display_name: editName.trim() || 'Senior Scholar',
      grade: editGrade,
      avatar: editAvatar
    };
    setUser(updated);
    localStorage.setItem('learnmate_user', JSON.stringify(updated));
    setIsEditingProfile(false);
  };

  // Compute Real Analytics from History
  const totalAssessments = history.length;
  const totalXpEarned = history.reduce((acc, curr) => acc + (curr.xpEarned || curr.score * 10 || 0), 150);
  const avgScorePercentage = totalAssessments > 0
    ? Math.round(history.reduce((acc, curr) => acc + ((curr.score / curr.total) * 100), 0) / totalAssessments)
    : 78;

  // Aggregate Subject Mastery from real history
  const subjectMap = {};
  history.forEach((item) => {
    const subj = item.subject || 'General Studies';
    if (!subjectMap[subj]) subjectMap[subj] = { totalPct: 0, count: 0 };
    const pct = Math.round((item.score / item.total) * 100);
    subjectMap[subj].totalPct += pct;
    subjectMap[subj].count += 1;
  });

  const subjectLabels = Object.keys(subjectMap).length > 0
    ? Object.keys(subjectMap)
    : ['Core Mathematics', 'English', 'Physics', 'Chemistry', 'Biology'];

  const subjectDataValues = subjectLabels.map((subj) => {
    if (subjectMap[subj]) {
      return Math.round(subjectMap[subj].totalPct / subjectMap[subj].count);
    }
    return Math.floor(Math.random() * 20) + 75; // Default baseline if empty
  });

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

  // Weekly Activity Trend Data
  const weeklyData = {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    datasets: [
      {
        label: 'Assessments & Blitzes Completed',
        data: [2, 4, 3, 6, 5, history.length > 0 ? history.length : 8, 7],
        borderColor: '#ec4899',
        backgroundColor: 'rgba(236, 72, 153, 0.15)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  // Calendar dates for the calendar card widget
  const today = new Date();
  const currentMonthName = today.toLocaleString('default', { month: 'long' });
  const currentDayNum = today.getDate();
  const currentYear = today.getFullYear();

  return (
    <div>
      <h2 className="fw-bold text-white font-fun mb-4">📊 Learning Analytics & Performance Hub</h2>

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
            <small className="text-muted fw-bold">CBC CURRICULUM</small>
            <h3 className="fw-bold font-fun text-primary mb-0">Active 🟢</h3>
          </div>
        </div>
      </div>

      <div className="row g-4 mb-4">
        {/* GRAPHS SECTION */}
        <div className="col-lg-7">
          <div className="glass-panel p-4 rounded-4 mb-4">
            <h5 className="fw-bold font-fun text-dark mb-3">Weekly Activity Trend 📈</h5>
            <Line data={weeklyData} options={{ responsive: true }} />
          </div>

          <div className="glass-panel p-4 rounded-4">
            <h5 className="fw-bold font-fun text-dark mb-3">Subject Mastery & Competencies 🎯</h5>
            <Bar data={subjectScores} options={{ responsive: true }} />
          </div>
        </div>

        {/* PROFILE CARD & CALENDAR WIDGET */}
        <div className="col-lg-5 d-flex flex-column gap-4">
          {/* Profile Card */}
          <div className="glass-panel p-4 rounded-4 text-center position-relative">
            <div className="position-absolute top-0 end-0 p-3">
              <button
                onClick={() => setIsEditingProfile(!isEditingProfile)}
                className="btn btn-sm btn-dark rounded-pill px-3 fw-bold"
              >
                {isEditingProfile ? 'Cancel' : '✏️ Edit Profile'}
              </button>
            </div>

            <div className="display-3 mb-2">{user.avatar}</div>
            <h4 className="fw-bold font-fun text-dark mb-1">{user.display_name}</h4>
            <div className="badge bg-warning text-dark rounded-pill px-3 py-1 fw-bold mb-3">
              {user.grade} • {totalXpEarned} XP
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
                <button type="submit" className="btn btn-sm btn-gradient w-100 rounded-pill fw-bold">
                  Save Changes ✅
                </button>
              </form>
            ) : (
              <p className="text-muted small mb-0">
                Registered student under the Kenyan Competency-Based Curriculum (CBC) Senior School framework. Keep up the streak!
              </p>
            )}
          </div>

          {/* Calendar Card Widget */}
          <div className="glass-panel p-4 rounded-4 text-center">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h5 className="fw-bold font-fun text-dark mb-0">📅 Study Schedule</h5>
              <span className="badge bg-primary rounded-pill">{currentMonthName} {currentYear}</span>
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
            <small className="text-muted">
              📚 Daily KNEC Revision Target: Active & On Track
            </small>
          </div>
        </div>
      </div>

      {/* ASSESSMENT HISTORY TABLE */}
      <div className="glass-panel p-4 rounded-4 shadow-sm">
        <h5 className="fw-bold font-fun text-dark mb-3">📋 Assessment & Quick Challenge History</h5>
        {history.length === 0 ? (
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
                {history.map((record, index) => {
                  const percentage = Math.round((record.score / record.total) * 100);
                  const badgeColor = percentage >= 70 ? 'bg-success' : percentage >= 40 ? 'bg-warning text-dark' : 'bg-danger';

                  return (
                    <tr key={index}>
                      <td className="fw-bold text-dark">
                        {record.subject || record.type || 'Exam Paper'}
                      </td>
                      <td>{record.topic || 'General Strand'}</td>
                      <td>
                        <span className="badge bg-secondary">{record.grade || user.grade}</span>
                      </td>
                      <td>
                        <span className={`badge ${badgeColor} px-2 py-1`}>
                          {record.score} / {record.total} ({percentage}%)
                        </span>
                      </td>
                      <td className="fw-bold text-warning">+{record.xpEarned || record.score * 10} ⚡</td>
                      <td className="text-muted small">
                        {record.timestamp ? new Date(record.timestamp).toLocaleDateString() : 'Today'}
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