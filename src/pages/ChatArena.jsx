import React, { useState, useEffect, useRef } from 'react';
import MathText from '../components/MathText';
import './ChatArena.css';

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export default function ChatArena({
  activeSession,
  currentSubjectObj,
  selectedTopic,
  setSelectedTopic,
  setActiveSession,
  onNewChat
}) {
  const [input, setInput] = useState('');
  const [modelType, setModelType] = useState('math');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const bottomRef = useRef(null);
  const abortRef = useRef(null);

  const messages = activeSession?.messages || [];

  // Automatically scroll to the latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end'
    });
  }, [messages.length, messages[messages.length - 1]?.content, isLoading]);

  // Stop an active request when leaving the page
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Safe wrapper for setActiveSession to prevent non-function crashes
  const safeSetActiveSession = (updaterOrValue) => {
    if (typeof setActiveSession === 'function') {
      setActiveSession(updaterOrValue);
    } else {
      console.warn('setActiveSession passed to ChatArena is not a function:', setActiveSession);
    }
  };

  // Update the currently selected session
  const updateSession = (sessionId, fallback, updater) => {
    safeSetActiveSession(previous => {
      const target =
        previous?.id === sessionId ? previous : fallback;

      return updater(target);
    });
  };

  // Send message to FastAPI
  const handleSendMessage = async (promptText) => {
    const prompt = promptText.trim();

    if (!prompt || isLoading) return;

    setError('');

    const sessionId =
      activeSession?.id ||
      `session_${Date.now()}`;

    const session = activeSession || {
      id: sessionId,
      title: prompt.slice(0, 30),
      subject: currentSubjectObj?.subject || 'General Studies',
      messages: []
    };

    const userMessage = {
      role: 'user',
      content: prompt
    };

    const assistantMessage = {
      role: 'assistant',
      content: ''
    };

    const updatedSession = {
      ...session,
      messages: [
        ...(session.messages || []),
        userMessage,
        assistantMessage
      ]
    };

    // Immediately display the user's message safely
    safeSetActiveSession(updatedSession);

    setInput('');
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let assistantReply = '';

    try {
      // Backend expects Form data
      const formData = new URLSearchParams();

      formData.append('prompt', prompt);
      formData.append('session_id', sessionId);
      formData.append('model', modelType);

      const response = await fetch(
        `${API_BASE}/api/chat/stream`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: formData.toString(),
          signal: controller.signal
        }
      );

      if (!response.ok) {
        throw new Error(
          `Backend error: ${response.status} ${response.statusText}`
        );
      }

      if (!response.body) {
        throw new Error('The server did not provide a response stream.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      // Read the response progressively
      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        const chunk = decoder.decode(value, {
          stream: true
        });

        assistantReply += chunk;

        updateSession(sessionId, updatedSession, target => {
          const currentMessages = [...target.messages];

          const lastIndex = currentMessages.length - 1;

          if (currentMessages[lastIndex]?.role === 'assistant') {
            currentMessages[lastIndex] = {
              role: 'assistant',
              content: assistantReply
            };
          }

          return {
            ...target,
            messages: currentMessages
          };
        });
      }

      // Flush any remaining decoder content
      assistantReply += decoder.decode();

      updateSession(sessionId, updatedSession, target => {
        const currentMessages = [...target.messages];

        const lastIndex = currentMessages.length - 1;

        if (currentMessages[lastIndex]?.role === 'assistant') {
          currentMessages[lastIndex] = {
            role: 'assistant',
            content: assistantReply
          };
        }

        return {
          ...target,
          messages: currentMessages
        };
      });

    } catch (err) {
      // Handle cancellation silently without cluttering console logs
      if (err.name === 'AbortError') {
        return;
      }

      console.error('LearnMate Chat Error:', err);

      const errorMessage =
        'I could not connect to the learning engine. Please check your backend and try again.';

      setError(err.message || errorMessage);

      updateSession(sessionId, updatedSession, target => {
        const currentMessages = [...target.messages];

        const lastIndex = currentMessages.length - 1;

        if (currentMessages[lastIndex]?.role === 'assistant') {
          currentMessages[lastIndex] = {
            role: 'assistant',
            content: `⚠️ ${errorMessage}`
          };
        }

        return {
          ...target,
          messages: currentMessages
        };
      });

    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  };

  // Submit chat form
  const handleSubmit = (e) => {
    e.preventDefault();
    handleSendMessage(input);
  };

  // Start a guided lesson from a curriculum topic
  const handleTopicClick = (topic) => {
    if (isLoading) return;

    setSelectedTopic?.(topic);

    const subject =
      currentSubjectObj?.subject || 'General Studies';

    const grade =
      currentSubjectObj?.grade || 'Senior School';

    const prompt = `Hey Buddy! Let's start an interactive lesson on "${topic}" for ${grade} ${subject}. Give me a fun introduction and our first step!`;

    handleSendMessage(prompt);
  };

  // New conversation
  const handleNewChat = () => {
    if (isLoading) {
      abortRef.current?.abort();
    }

    setInput('');
    setError('');
    onNewChat?.();
  };

  const subjectName =
    currentSubjectObj?.subject || 'General Learning';

  const grade =
    currentSubjectObj?.grade || 'All Grades';

  const subjectIcon =
    currentSubjectObj?.icon || '📚';

  const topics =
    currentSubjectObj?.topics || [];

  return (
    <div className="learnmate-arena">

      {/* HEADER */}
      <header className="arena-header">

        <div className="arena-brand">

          <div className="arena-logo">
            {subjectIcon}
          </div>

          <div>
            <h5>{subjectName}</h5>
            <span>{grade} • AI Learning Arena</span>
          </div>

        </div>

        <div className="arena-controls">

          <select
            className="arena-model"
            value={modelType}
            onChange={(e) => setModelType(e.target.value)}
            disabled={isLoading}
          >
            <option value="math">🧮 Math & Science</option>
            <option value="coder">💻 Coding Assistant</option>
          </select>

          <button
            className="arena-new-chat"
            onClick={handleNewChat}
          >
            + New Chat
          </button>

        </div>

      </header>


      {/* LEARNING PROGRESS BAR */}
      <div className="arena-info">

        <div>
          <span className="status-dot"></span>
          Local AI Engine
        </div>

        <div>
          {selectedTopic
            ? `📌 ${selectedTopic}`
            : 'Choose a topic to begin'}
        </div>

      </div>


      {/* Inside ChatArena.jsx topic selector */}
      <div className="mb-3">
        <label className="form-label fw-bold small">🎯 ACTIVE CURRICULUM TOPICS:</label>
        <div className="d-flex flex-wrap gap-2">
          {currentSubjectObj?.topics?.map((topic, idx) => {
            // Clean up strand prefix if present so only topic text shows
            const cleanTopic = topic.includes('—') ? topic.split('—')[1].trim() : topic;
            const isSelected = selectedTopic === topic;

            return (
              <button
                key={idx}
                onClick={() => setSelectedTopic(topic)}
                className={`btn btn-sm rounded-pill px-3 fw-bold ${
                  isSelected ? 'btn-warning text-dark shadow-sm' : 'btn-light text-dark border'
                }`}
              >
                📚 {cleanTopic}
              </button>
            );
          })}
        </div>
      </div>

      {/* CHAT AREA */}
      <main className="arena-chat">

        {messages.length === 0 && (
          <div className="arena-welcome">

            <div className="welcome-icon">
              🚀
            </div>

            <h2>Welcome to LearnMate!</h2>

            <p>
              Your personal learning companion is ready.
              Explore your curriculum, ask questions and
              learn one concept at a time.
            </p>

            <div className="welcome-suggestions">

              <button
                onClick={() => handleSendMessage(
                  `Introduce me to ${subjectName} for ${grade}.`
                )}
                disabled={isLoading}
              >
                📖 Introduce this subject
              </button>

              <button
                onClick={() => handleSendMessage(
                  `Give me a challenging revision question in ${subjectName}.`
                )}
                disabled={isLoading}
              >
                🧠 Test my knowledge
              </button>

              <button
                onClick={() => handleSendMessage(
                  `Explain the most important concepts in ${subjectName}.`
                )}
                disabled={isLoading}
              >
                💡 Explain key concepts
              </button>

            </div>

          </div>
        )}


        {/* CHAT MESSAGES */}
        <div className="message-list">

          {messages.map((msg, index) => {
            const isUser = msg.role === 'user';

            return (
              <div
                key={`${activeSession?.id || 'new'}-${index}`}
                className={`message-row ${
                  isUser ? 'user-row' : 'assistant-row'
                }`}
              >

                {!isUser && (
                  <div className="message-avatar bot-avatar">
                    🤖
                  </div>
                )}

                <div
                  className={`message-bubble ${
                    isUser ? 'user-bubble' : 'bot-bubble'
                  }`}
                >

                  {!isUser && (
                    <div className="message-label">
                      BUDDY • AI TEACHER
                    </div>
                  )}

                  {isUser ? (
                    <div className="message-content">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="message-content">
                      <MathText content={msg.content || ''} />
                    </div>
                  )}

                  {!isUser && msg.content && (
                    <div className="message-footer">
                      LearnMate AI
                    </div>
                  )}

                </div>

                {isUser && (
                  <div className="message-avatar user-avatar">
                    👤
                  </div>
                )}

              </div>
            );
          })}

          {/* THINKING INDICATOR */}
          {isLoading &&
            messages[messages.length - 1]?.content === '' && (
              <div className="message-row assistant-row">

                <div className="message-avatar bot-avatar">
                  🤖
                </div>

                <div className="message-bubble bot-bubble thinking">

                  <span className="thinking-dot"></span>
                  <span className="thinking-dot"></span>
                  <span className="thinking-dot"></span>

                  <span>Buddy is thinking...</span>

                </div>

              </div>
            )}

        </div>

        <div ref={bottomRef}></div>

      </main>


      {/* ERROR MESSAGE */}
      {error && (
        <div className="arena-error">
          ⚠️ {error}
        </div>
      )}


      {/* INPUT AREA */}
      <footer className="arena-footer">

        <form
          className="arena-input-form"
          onSubmit={handleSubmit}
        >

          <input
            type="text"
            placeholder="Ask Buddy anything..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
          />

          <button
            type="submit"
            disabled={isLoading || !input.trim()}
          >
            {isLoading ? '...' : '➤'}
          </button>

        </form>

        <div className="arena-disclaimer">
          LearnMate AI • Your journey to understanding starts here.
        </div>

      </footer>

    </div>
  );
}
