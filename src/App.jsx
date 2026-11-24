import React, { useState, useEffect } from 'react';

import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import ChatArena from './pages/ChatArena';
import Analytics from './pages/Analytics';
import ExamPage from './pages/ExamPage';
import QuickChallenge from './pages/QuickChallenge'; // <-- Imported Arcade Game

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');

  const [curriculum, setCurriculum] = useState([]);
  const [selectedGrade, setSelectedGrade] = useState('Grade 10');

  const [currentSubjectObj, setCurrentSubjectObj] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState('');

  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);

  const activeSession =
    sessions.find(
      (session) => String(session.id) === String(activeSessionId)
    ) || null;

  useEffect(() => {
    const loadData = async () => {
      try {
        const [curriculumResponse, sessionsResponse] = await Promise.all([
          fetch(`${API_BASE}/api/curriculum`),
          fetch(`${API_BASE}/api/sessions`)
        ]);

        if (curriculumResponse.ok) {
          const data = await curriculumResponse.json();
          const list = data.curriculum || [];

          setCurriculum(list);

          const defaultSubject = list.find(
            (subject) => subject.grade === 'Grade 10'
          );

          if (defaultSubject) {
            setCurrentSubjectObj(defaultSubject);
          }
        }

        if (sessionsResponse.ok) {
          const data = await sessionsResponse.json();
          setSessions(data.sessions || []);
        }
      } catch (error) {
        console.error('Could not load LearnMate data:', error);
      }
    };

    loadData();
  }, []);

  const setActiveSession = (updaterOrValue) => {
    if (typeof updaterOrValue !== 'function') {
      if (!updaterOrValue) return;

      setActiveSessionId(updaterOrValue.id);

      setSessions((previous) => {
        const exists = previous.some(
          (session) =>
            String(session.id) === String(updaterOrValue.id)
        );

        if (exists) {
          return previous.map((session) =>
            String(session.id) === String(updaterOrValue.id)
              ? updaterOrValue
              : session
          );
        }

        return [updaterOrValue, ...previous];
      });

      return;
    }

    setSessions((previous) => {
      const current = previous.find(
        (session) =>
          String(session.id) === String(activeSessionId)
      ) || null;

      const next = updaterOrValue(current);

      if (!next) return previous;

      const exists = previous.some(
        (session) => String(session.id) === String(next.id)
      );

      if (exists) {
        return previous.map((session) =>
          String(session.id) === String(next.id) ? next : session
        );
      }

      return [next, ...previous];
    });
  };

  const handleLaunchTopic = (subject, topic, targetPage) => {
    setCurrentSubjectObj(subject);
    setSelectedTopic(topic);

    if (targetPage === 'chats') {
      const newSession = {
        id: `session_${Date.now()}`,
        title: topic,
        subject: `${subject.grade} • ${subject.subject}`,
        updated_at: 'Just now',
        messages: []
      };

      setSessions((previous) => [newSession, ...previous]);
      setActiveSessionId(newSession.id);
    }

    setActiveTab(targetPage);
  };

  const handleCreateNewChat = () => {
    const newSession = {
      id: `session_${Date.now()}`,
      title: selectedTopic || currentSubjectObj?.subject || 'Study Session',
      subject: currentSubjectObj
        ? `${currentSubjectObj.grade} • ${currentSubjectObj.subject}`
        : 'General',
      updated_at: 'Just now',
      messages: []
    };

    setSessions((previous) => [newSession, ...previous]);
    setActiveSessionId(newSession.id);
    setActiveTab('chats');
  };

  const handleSelectChat = (sessionId) => {
    setActiveSessionId(sessionId);
    setActiveTab('chats');
  };

  return (
    <div className="container-fluid p-0">
      <div className="row g-0">

        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />

        <main
          className="col-md-9 col-lg-10 p-4 overflow-y-auto"
          style={{ maxHeight: '100vh' }}
        >

          {activeTab === 'dashboard' && (
            <Dashboard
              curriculum={curriculum}
              selectedGrade={selectedGrade}
              setSelectedGrade={setSelectedGrade}
              recentChats={sessions}
              onSelectChat={handleSelectChat}
              onLaunchTopic={handleLaunchTopic}
            />
          )}

          {activeTab === 'chats' && (
            <ChatArena
              activeSession={activeSession}
              setActiveSession={setActiveSession}
              currentSubjectObj={currentSubjectObj}
              selectedTopic={selectedTopic}
              setSelectedTopic={setSelectedTopic}
              onNewChat={handleCreateNewChat}
            />
          )}

          {activeTab === 'analytics' && (
            <Analytics />
          )}

          {activeTab === 'exam' && (
            <ExamPage
              selectedGrade={selectedGrade}
            />
          )}

          {activeTab === 'challenge' && (
            <QuickChallenge
              selectedGrade={selectedGrade}
            />
          )}

        </main>
      </div>
    </div>
  );
}