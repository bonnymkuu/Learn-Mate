import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import MathText from '../components/MathText';

const GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
const GROQ_API_KEY = (
  import.meta.env.VITE_GROQ_API_KEY ||
  import.meta.env.GROQ_API_KEY ||
  ''
).trim();
const GROQ_MODEL = (
  import.meta.env.VITE_GROQ_MODEL ||
  import.meta.env.GROQ_MODEL ||
  'llama-3.3-70b-versatile'
).trim();

function slugify(value = '') {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function formatMessageTime(ts) {
  if (!ts) {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const dateObj = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(dateObj.getTime())) return 'Just now';
  return dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getGeminiModels() {
  const raw = (import.meta.env.VITE_GEMINI_MODELS || import.meta.env.GEMINI_MODELS || '').trim();
  if (!raw) return ['gemini-3.8-flash'];
  const list = raw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return list.length > 0 ? list : ['gemini-3.8-flash'];
}

async function requestGeminiModelWithRetry(model, body, maxAttempts = 2) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${GEMINI_API_KEY}`;
  let lastErr = '';

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const data = await res.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (reply) return { reply };
        return { error: `[gemini/${model}] Empty response`, retryable: false };
      }

      const errBody = await res.text();
      lastErr = `[gemini/${model}] HTTP ${res.status}: ${errBody}`;

      if (res.status === 404 || res.status === 400) {
        return { error: lastErr, retryable: false };
      }

      if ([429, 500, 502, 503, 504].includes(res.status)) {
        if (attempt < maxAttempts - 1) {
          const delayMs = 1500 * Math.pow(2, attempt);
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
        return { error: lastErr, retryable: true };
      }

      return { error: lastErr, retryable: false };
    } catch (err) {
      lastErr = `[gemini/${model}] ${err.message}`;
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return { error: lastErr, retryable: true };
    }
  }

  return { error: lastErr, retryable: true };
}

async function callGroqChat({ systemInstruction, validHistory, cleanPrompt }) {
  if (!GROQ_API_KEY) {
    throw new Error('Groq API key is not configured (VITE_GROQ_API_KEY).');
  }

  const messages = [
    { role: 'system', content: systemInstruction },
    ...validHistory.map((m) => ({
      role: m.role === 'model' ? 'assistant' : 'user',
      content: m.parts[0].text,
    })),
    { role: 'user', content: cleanPrompt },
  ];

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages,
      temperature: 0.65,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`[groq/${GROQ_MODEL}] HTTP ${res.status}: ${errBody}`);
  }

  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error(`[groq/${GROQ_MODEL}] Empty response`);
  }
  return reply;
}

async function generateTutorReply({ promptText, grade, subject, topic, history = [] }) {
  const cleanPrompt = String(promptText || '').trim();
  if (!cleanPrompt) {
    throw new Error('Cannot send an empty message.');
  }

  const errors = [];
  let hitBusy = false;

  const systemInstruction = `You are LearnMate AI, an encouraging KICD Senior School tutor in Kenya assisting a ${grade} student in ${subject} (Topic/Sub-strand: ${topic || 'General'}). Explain concepts clearly step-by-step, use Kenyan/real-world examples where helpful, and format mathematical expressions cleanly using LaTeX ($...$ or $$...$$).`;

  const validHistory = history
    .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-4)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.trim() }],
    }));

  // 1. Try Gemini models first
  if (GEMINI_API_KEY) {
    const models = getGeminiModels();
    const fullBody = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [...validHistory, { role: 'user', parts: [{ text: cleanPrompt }] }],
      generationConfig: { temperature: 0.65 },
    };

    for (const model of models) {
      const res = await requestGeminiModelWithRetry(model, fullBody, 2);
      if (res.reply) return res.reply;
      if (res.retryable) hitBusy = true;
      errors.push(res.error);
    }

    if (hitBusy) {
      const compactBody = {
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemInstruction}\n\nStudent Question: ${cleanPrompt}` }],
          },
        ],
        generationConfig: { temperature: 0.65 },
      };

      for (const model of models) {
        const res = await requestGeminiModelWithRetry(model, compactBody, 1);
        if (res.reply) return res.reply;
        errors.push(`${res.error} (compact retry)`);
      }
    }
  } else {
    errors.push('VITE_GEMINI_API_KEY is missing');
  }

  // 2. Fall back to Groq when Gemini fails
  if (GROQ_API_KEY) {
    try {
      return await callGroqChat({ systemInstruction, validHistory, cleanPrompt });
    } catch (groqErr) {
      errors.push(groqErr.message);
    }
  }

  const prefix = hitBusy
    ? 'Online AI models are experiencing high traffic right now. Please wait a few seconds and try again.'
    : 'Could not reach any configured AI model.';

  throw new Error(`${prefix} (${errors.join(' | ')})`);
}

export default function ChatArena({
  selectedGrade = 'Grade 10',
  activeSubjectObj = null,
  activeTopic = '',
  activeSessionId: propSessionId = null,
  onSessionChange,
}) {
  const [user, setUser] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState(activeSubjectObj?.subject || 'Mathematics');
  const [topic, setTopic] = useState(activeTopic || 'General Revision');

  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(propSessionId || null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Edit message state
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Copy & Voice state
  const [copiedId, setCopiedId] = useState(null);
  const [speakingId, setSpeakingId] = useState(null);

  // Handwritten font toggle (on by default per request)
  const [handwrittenFont, setHandwrittenFont] = useState(true);

  const bottomRef = useRef(null);

  useEffect(() => {
    if (activeSubjectObj?.subject) setSubject(activeSubjectObj.subject);
  }, [activeSubjectObj]);

  useEffect(() => {
    if (activeTopic) setTopic(activeTopic);
  }, [activeTopic]);

  useEffect(() => {
    if (propSessionId) setSessionId(propSessionId);
  }, [propSessionId]);

  // Auth + load sessions list
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser || null);
      if (!fbUser) {
        setSessions([]);
        setMessages([]);
        return;
      }

      try {
        const q = query(
          collection(db, 'users', fbUser.uid, 'sessions'),
          orderBy('updated_at', 'desc')
        );
        const snap = await getDocs(q);
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        setSessions(list);

        if (!sessionId && list.length > 0) {
          setSessionId(list[0].id);
        }
      } catch (err) {
        console.error('Error loading chat sessions:', err);
      }
    });

    return () => unsub();
  }, []);

  // Load KICD subjects for current grade
  useEffect(() => {
    let active = true;
    async function loadSubs() {
      try {
        const gradeId = slugify(selectedGrade) || 'grade_10';
        const snap = await getDocs(collection(db, 'kicd_curriculum', gradeId, 'subjects'));
        if (!active) return;
        const loaded = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setSubjects(loaded);
        if (!activeSubjectObj?.subject && loaded.length > 0 && !subject) {
          setSubject(loaded[0].subject);
        }
      } catch (err) {
        console.error('Error loading subjects for chat:', err);
      }
    }
    loadSubs();
    return () => {
      active = false;
    };
  }, [selectedGrade]);

  // Load messages for active session
  useEffect(() => {
    if (!user?.uid || !sessionId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    async function fetchMessages() {
      setLoadingMessages(true);
      try {
        const sessSnap = await getDoc(doc(db, 'users', user.uid, 'sessions', sessionId));
        if (sessSnap.exists() && !cancelled) {
          const sData = sessSnap.data();
          if (sData.subject) setSubject(sData.subject);
          if (sData.topic) setTopic(sData.topic);
        }

        const msgQuery = query(
          collection(db, 'users', user.uid, 'sessions', sessionId, 'messages'),
          orderBy('created_at', 'asc')
        );
        const snap = await getDocs(msgQuery);
        if (cancelled) return;

        const items = snap.docs.map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            role: raw.role || 'user',
            content: raw.content || '',
            edited: Boolean(raw.edited),
            created_at: raw.created_at || null,
          };
        });
        setMessages(items);
      } catch (err) {
        console.error('Error loading messages:', err);
        if (!cancelled) setErrorMsg('Could not load saved chat messages.');
      } finally {
        if (!cancelled) setLoadingMessages(false);
      }
    }

    fetchMessages();
    return () => {
      cancelled = true;
    };
  }, [user, sessionId]);

  // Auto-scroll smoothly when new messages arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, sending]);

  const ensureSession = async (firstPromptText) => {
    if (sessionId) return sessionId;
    const newId = `session_${Date.now()}`;
    const title =
      firstPromptText.length > 36 ? `${firstPromptText.slice(0, 36)}...` : firstPromptText;

    if (user?.uid) {
      await setDoc(doc(db, 'users', user.uid, 'sessions', newId), {
        title,
        subject: subject || 'General',
        grade: selectedGrade,
        topic: topic || 'General Revision',
        updated_at: serverTimestamp(),
      });
      setSessions((prev) => [
        { id: newId, title, subject: subject || 'General', topic: topic || 'General Revision' },
        ...prev,
      ]);
    }
    setSessionId(newId);
    if (onSessionChange) onSessionChange(newId);
    return newId;
  };

  const handleNewChat = () => {
    const newId = `session_${Date.now()}`;
    setSessionId(newId);
    setMessages([]);
    setEditingId(null);
    setErrorMsg('');
    if (onSessionChange) onSessionChange(newId);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setErrorMsg('');
    setInputText('');

    const optimisticUserMsg = {
      id: `temp_u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      created_at: new Date(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const activeId = await ensureSession(trimmed);

      let savedUserDocRef = null;
      if (user?.uid) {
        savedUserDocRef = await addDoc(
          collection(db, 'users', user.uid, 'sessions', activeId, 'messages'),
          {
            role: 'user',
            content: trimmed,
            created_at: serverTimestamp(),
          }
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === optimisticUserMsg.id ? { ...m, id: savedUserDocRef.id } : m))
        );
      }

      const aiText = await generateTutorReply({
        promptText: trimmed,
        grade: selectedGrade,
        subject: subject || 'General',
        topic,
        history: [...messages, optimisticUserMsg],
      });

      let aiDocId = `temp_a_${Date.now()}`;
      if (user?.uid) {
        const savedAiRef = await addDoc(
          collection(db, 'users', user.uid, 'sessions', activeId, 'messages'),
          {
            role: 'assistant',
            content: aiText,
            created_at: serverTimestamp(),
          }
        );
        aiDocId = savedAiRef.id;

        const titleText = trimmed.length > 36 ? `${trimmed.slice(0, 36)}...` : trimmed;
        await setDoc(
          doc(db, 'users', user.uid, 'sessions', activeId),
          {
            title: titleText,
            subject: subject || 'General',
            grade: selectedGrade,
            topic: topic || 'General Revision',
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: aiDocId,
          role: 'assistant',
          content: aiText,
          created_at: new Date(),
        },
      ]);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to get response from AI tutor.');
    } finally {
      setSending(false);
    }
  };

  const startEditing = (msg) => {
    setEditingId(msg.id);
    setEditDraft(msg.content);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDraft('');
  };

  const handleSaveEdit = async (msg, idx) => {
    const updatedText = editDraft.trim();
    if (!updatedText || savingEdit) return;

    setSavingEdit(true);
    setErrorMsg('');

    try {
      if (user?.uid && sessionId && !msg.id.startsWith('temp_')) {
        await updateDoc(
          doc(db, 'users', user.uid, 'sessions', sessionId, 'messages', msg.id),
          {
            content: updatedText,
            edited: true,
            edited_at: serverTimestamp(),
          }
        );
      }

      const nextMessages = messages.map((m) =>
        m.id === msg.id ? { ...m, content: updatedText, edited: true } : m
      );

      // If the very next message is an assistant reply, refresh it based on the edited prompt
      const nextMsg = messages[idx + 1];
      if (msg.role === 'user' && nextMsg && nextMsg.role === 'assistant') {
        const refreshedReply = await generateTutorReply({
          promptText: updatedText,
          grade: selectedGrade,
          subject: subject || 'General',
          topic,
          history: nextMessages.slice(0, idx),
        });

        if (user?.uid && sessionId && !nextMsg.id.startsWith('temp_')) {
          await updateDoc(
            doc(db, 'users', user.uid, 'sessions', sessionId, 'messages', nextMsg.id),
            {
              content: refreshedReply,
              edited: true,
              edited_at: serverTimestamp(),
            }
          );
        }

        nextMessages[idx + 1] = {
          ...nextMsg,
          content: refreshedReply,
          edited: true,
        };
      }

      setMessages(nextMessages);
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      setErrorMsg(err.message || 'Could not update message.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    if (!msgId) return;
    if (speakingId === msgId && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }

    setMessages((prev) => prev.filter((m) => m.id !== msgId));

    if (user?.uid && sessionId && !msgId.startsWith('temp_')) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'sessions', sessionId, 'messages', msgId));
      } catch (err) {
        console.error('Error deleting message:', err);
        setErrorMsg('Could not delete message from database.');
      }
    }
  };

  const handleCopy = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      setErrorMsg('Clipboard access is blocked in this browser.');
    }
  };

  const handleListen = (msg) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorMsg('Text-to-speech is not supported in this browser.');
      return;
    }

    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = msg.content.replace(/\$+/g, '').replace(/[#*_`]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="chat-arena-root w-100">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&display=swap');

        .chat-handwritten {
          font-family: 'Caveat', cursive;
          font-size: 1.55rem;
          line-height: 1.35;
          letter-spacing: 0.2px;
        }

        .chat-standard-font {
          font-size: 1rem;
          line-height: 1.6;
        }

        .user-chat-card {
          background: linear-gradient(135deg, #1d4ed8 0%, #4338ca 65%, #6d28d9 100%);
          color: #ffffff;
          border: 1.5px solid rgba(147, 197, 253, 0.55);
          border-bottom-right-radius: 6px !important;
          box-shadow: 0 10px 24px rgba(29, 78, 216, 0.28);
        }

        .ai-chat-card {
          background: rgba(255, 255, 255, 0.96);
          color: #0f172a;
          border: 1.5px solid rgba(236, 72, 153, 0.35);
          border-bottom-left-radius: 6px !important;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14);
        }
                  
        .wa-msg-row {
          display: flex;
          align-items: flex-start;
          gap: 8px;
        }

        .wa-msg-row.is-user {
          flex-direction: row-reverse;
        }

        .wa-avatar-circle {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          font-size: 1.05rem;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.22);
        }

        .wa-avatar-user {
          background: linear-gradient(135deg, #0ea5e9, #4f46e5);
          border: 2px solid #facc15;
          color: #ffffff;
        }

        .wa-avatar-ai {
          background: linear-gradient(135deg, #ec4899, #8b5cf6);
          border: 2px solid #38bdf8;
          color: #ffffff;
        }

        /* 3 rounded corners + 1 sharp corner pointing toward sender */
        .wa-bubble-wrap {
          position: relative;
          max-width: 78%;
          min-width: 215px;
          padding: 12px 14px 8px;
        }

        .wa-bubble-user {
          background: linear-gradient(135deg, #0284c7 0%, #2563eb 65%, #4f46e5 100%);
          color: #ffffff;
          border-radius: 18px 2px 18px 18px;
          border: 1px solid rgba(186, 230, 253, 0.5);
          box-shadow: 0 8px 20px rgba(37, 99, 235, 0.25);
        }

        .wa-bubble-user::after {
          content: '';
          position: absolute;
          top: 0;
          right: -8px;
          width: 0;
          height: 0;
          border-top: 10px solid #0284c7;
          border-right: 9px solid transparent;
        }

        .wa-bubble-ai {
          background: rgba(255, 255, 255, 0.97);
          color: #0f172a;
          border-radius: 2px 18px 18px 18px;
          border: 1px solid rgba(236, 72, 153, 0.35);
          box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12);
        }

        .wa-bubble-ai::before {
          content: '';
          position: absolute;
          top: 0;
          left: -8px;
          width: 0;
          height: 0;
          border-top: 10px solid rgba(255, 255, 255, 0.97);
          border-left: 9px solid transparent;
        }

        .wa-card-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 8px;
          padding-top: 6px;
          border-top: 1px solid rgba(148, 163, 184, 0.25);
          flex-wrap: wrap;
        }

        .wa-meta-time {
          font-size: 0.72rem;
          opacity: 0.8;
          font-weight: 600;
        }

        .wa-icon-btn {
          border: none;
          background: rgba(255, 255, 255, 0.16);
          color: inherit;
          border-radius: 999px;
          padding: 2px 7px;
          font-size: 0.76rem;
          line-height: 1.3;
          cursor: pointer;
          transition: transform 0.12s ease, background 0.15s ease;
        }

        .wa-bubble-ai .wa-icon-btn {
          background: #f1f5f9;
          color: #1e293b;
        }

        .wa-icon-btn:hover {
          transform: scale(1.07);
          background: rgba(250, 204, 21, 0.35);
        }

        .wa-pill-btn {
          font-size: 0.74rem;
          padding: 2px 9px;
          border-radius: 999px;
          font-weight: 700;
          border: 1px solid rgba(15, 23, 42, 0.18);
          background: #f8fafc;
          color: #0f172a;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .wa-pill-btn:hover,
        .wa-pill-btn.active {
          background: #0f172a;
          color: #facc15;
          border-color: #0f172a;
        }

        @media (max-width: 767.98px) {
          .wa-bubble-wrap {
            max-width: 85%;
            min-width: 185px;
            padding: 10px 12px 7px;
          }
          .wa-avatar-circle {
            width: 30px;
            height: 30px;
            font-size: 0.92rem;
          }
        }

        .msg-action-icon-btn {
          border: none;
          background: rgba(255, 255, 255, 0.14);
          color: inherit;
          border-radius: 999px;
          padding: 3px 8px;
          font-size: 0.78rem;
          cursor: pointer;
          transition: transform 0.12s ease, background 0.15s ease;
        }
        .ai-chat-card .msg-action-icon-btn {
          background: #f1f5f9;
          color: #1e293b;
        }
        .msg-action-icon-btn:hover {
          transform: scale(1.06);
          background: rgba(250, 204, 21, 0.35);
        }

        .ai-utility-btn {
          font-size: 0.78rem;
          padding: 4px 10px;
          border-radius: 999px;
          font-weight: 700;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          color: #0f172a;
          transition: all 0.15s ease;
        }
        .ai-utility-btn:hover, .ai-utility-btn.active {
          background: #0f172a;
          color: #facc15;
          border-color: #0f172a;
        }

        /* Mobile: full width, no cramped inner scroll, floating compact bottom bar */
        @media (max-width: 767.98px) {
          .chat-arena-root {
            padding-bottom: 84px;
          }
          .chat-thread-surface {
            padding: 12px !important;
            border-radius: 18px !important;
          }
          .chat-bubble-col {
            max-width: 94% !important;
          }
          .floating-mobile-composer {
            position: fixed;
            left: 10px;
            right: 10px;
            bottom: 10px;
            z-index: 1040;
            background: rgba(15, 23, 42, 0.94);
            backdrop-filter: blur(12px);
            border: 1.5px solid #38bdf8;
            border-radius: 999px;
            padding: 5px 6px 5px 12px;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
          }
          .floating-mobile-composer input {
            font-size: 0.9rem !important;
            padding: 4px 6px !important;
          }
          .floating-mobile-composer .send-pill-btn {
            padding: 6px 14px !important;
            font-size: 0.85rem !important;
          }
        }
      `}</style>

      {/* Top Controls Bar */}
      <div className="glass-panel p-3 p-md-4 rounded-4 mb-3 text-white" style={{ background: 'rgba(15, 23, 42, 0.86)' }}>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <div>
            <span className="badge bg-warning text-dark rounded-pill fw-bold me-2">
              {selectedGrade}
            </span>
            <span className="fw-bold font-fun fs-5" style={{ color: '#38bdf8' }}>
              💬 AI Tutor Chat Arena
            </span>
          </div>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setHandwrittenFont((v) => !v)}
              className="btn btn-sm rounded-pill px-3 fw-bold"
              style={{
                background: handwrittenFont ? '#facc15' : 'rgba(255,255,255,0.12)',
                color: handwrittenFont ? '#0f172a' : '#fff',
              }}
            >
              ✍️ {handwrittenFont ? 'Handwritten: ON' : 'Handwritten: OFF'}
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="btn btn-sm btn-info text-dark rounded-pill px-3 fw-bold"
            >
              + New Chat
            </button>
          </div>
        </div>

        <div className="row g-2">
          <div className="col-6 col-md-4">
            <select
              className="form-select form-select-sm rounded-pill bg-dark text-white border-secondary fw-semibold"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              {subjects.length > 0 ? (
                subjects.map((s) => (
                  <option key={s.id || s.subject} value={s.subject}>
                    {s.icon || '📚'} {s.subject}
                  </option>
                ))
              ) : (
                <option value={subject}>{subject}</option>
              )}
            </select>
          </div>

          <div className="col-6 col-md-4">
            <input
              type="text"
              className="form-control form-control-sm rounded-pill bg-dark text-white border-secondary"
              placeholder="Topic / Sub-strand"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          {sessions.length > 0 && (
            <div className="col-12 col-md-4">
              <select
                className="form-select form-select-sm rounded-pill bg-dark text-warning border-warning fw-semibold"
                value={sessionId || ''}
                onChange={(e) => {
                  setSessionId(e.target.value);
                  if (onSessionChange) onSessionChange(e.target.value);
                }}
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    🕒 {s.title || s.id}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="alert alert-danger rounded-4 py-2 px-3 small d-flex justify-content-between align-items-center mb-3">
          <span>⚠️ {errorMsg}</span>
          <button type="button" className="btn-close btn-sm" onClick={() => setErrorMsg('')} />
        </div>
      )}

      {/* Auto-Expanding Chat Thread (No Fixed Height) */}
      <div
        className="chat-thread-surface glass-panel p-3 p-md-4 rounded-4 mb-3 w-100"
        style={{ background: 'rgba(241, 245, 249, 0.92)' }}
      >
        {loadingMessages ? (
          <div className="text-center py-5 text-muted">
            <div className="spinner-border spinner-border-sm text-primary me-2" />
            Loading saved conversation...
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-5 px-3 text-muted">
            <div className="fs-1 mb-2">🎓</div>
            <h5 className="fw-bold text-dark mb-1">
              Ask anything in {subject} ({selectedGrade})
            </h5>
            <p className="small mb-0">
              Your messages and AI explanations are saved directly to your Firebase account.
            </p>
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isEditing = editingId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`wa-msg-row ${isUser ? 'is-user justify-content-start' : 'justify-content-start'}`}
                >
                  {/* Circular Profile Avatar */}
                  <div
                    className={`wa-avatar-circle ${isUser ? 'wa-avatar-user' : 'wa-avatar-ai'}`}
                    title={isUser ? 'You' : 'LearnMate AI'}
                  >
                    {isUser ? '🦁' : '🤖'}
                  </div>

                  {/* WhatsApp Bubble (3 Rounded Corners + 1 Sharp Horn Corner) */}
                  <div className={`wa-bubble-wrap ${isUser ? 'wa-bubble-user' : 'wa-bubble-ai'}`}>
                    {isEditing ? (
                      <div>
                        <textarea
                          className="form-control form-control-sm rounded-3 mb-2 text-dark"
                          rows={2}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          disabled={savingEdit}
                        />
                        <div className="d-flex justify-content-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="btn btn-sm btn-light rounded-pill px-3"
                            disabled={savingEdit}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(msg, idx)}
                            className="btn btn-sm btn-warning text-dark fw-bold rounded-pill px-3"
                            disabled={savingEdit || !editDraft.trim()}
                          >
                            {savingEdit ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={handwrittenFont ? 'chat-handwritten' : 'chat-standard-font'}>
                        <MathText content={msg.content} />
                      </div>
                    )}

                    {/* Bottom Bar: Timestamp + Edit/Delete + Listen/Copy */}
                    <div className="wa-card-footer">
                      <span className="wa-meta-time">
                        {formatMessageTime(msg.created_at)}
                        {msg.edited ? ' • edited' : ''}
                      </span>

                      <div className="d-flex align-items-center gap-1 flex-wrap">
                        {!isUser && !isEditing && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleListen(msg)}
                              className={`wa-pill-btn ${speakingId === msg.id ? 'active' : ''}`}
                              title="Listen"
                            >
                              {speakingId === msg.id ? '⏹ Stop' : '🔊 Listen'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg)}
                              className={`wa-pill-btn ${copiedId === msg.id ? 'active' : ''}`}
                              title="Copy"
                            >
                              {copiedId === msg.id ? '✅ Copied' : '📋 Copy'}
                            </button>
                          </>
                        )}

                        {isUser && !isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditing(msg)}
                            className="wa-icon-btn"
                            title="Edit message"
                            aria-label="Edit message"
                          >
                            ✏️
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="wa-icon-btn"
                          title="Delete message"
                          aria-label="Delete message"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="wa-msg-row justify-content-start">
                <div className="wa-avatar-circle wa-avatar-ai">🤖</div>
                <div className="wa-bubble-wrap wa-bubble-ai d-flex align-items-center gap-2 py-3">
                  <div className="spinner-border spinner-border-sm text-primary" />
                  <span className={handwrittenFont ? 'chat-handwritten' : 'small fw-semibold'}>
                    Thinking...
                  </span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer (Compact Floating Pill on Phone, Standard Bar on Desktop) */}
      <form
        onSubmit={handleSendMessage}
        className="floating-mobile-composer d-flex align-items-center gap-2 p-2 rounded-pill bg-dark border border-info shadow"
      >
        <input
          type="text"
          className="form-control border-0 bg-transparent text-white shadow-none ps-3"
          placeholder={`Ask ${subject} question...`}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={sending}
        />
        <button
          type="submit"
          disabled={sending || !inputText.trim()}
          className="send-pill-btn btn btn-warning text-dark fw-bold rounded-pill px-4 py-2 flex-shrink-0"
        >
          {sending ? '...' : 'Send ➤'}
        </button>
      </form>
    </div>
  );
}