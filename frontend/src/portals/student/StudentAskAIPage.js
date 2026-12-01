import React, { useState, useEffect, useRef } from 'react';
import api from '../../api.js';
import { Icons, StudentLogo } from './StudentIcons.js';

const INITIAL_GREETING = {
  role: 'assistant',
  text: 'Hello! I am your **AI Scholarship Assistant**. I provide instant guidance on statutory scheme guidelines, official eligibility rules, required certificates, and your application status. What would you like to know?',
};

export default function StudentAskAIPage() {
  const [messages, setMessages] = useState([INITIAL_GREETING]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef();

  // Load previous question history from backend
  useEffect(() => {
    let isMounted = true;
    api
      .get('/student/questions')
      .then((data) => {
        if (!isMounted) return;
        const list = data.questions || [];
        if (list.length > 0) {
          const restored = [INITIAL_GREETING];
          // Questions are returned newest-first from backend, sort to chronological
          const chronological = [...list].reverse();
          for (const item of chronological) {
            restored.push({ role: 'user', text: item.question });
            if (item.answer) {
              restored.push({ role: 'assistant', text: item.answer, sources: item.sources });
            }
          }
          setMessages(restored);
        }
      })
      .catch((err) => {
        console.warn('Could not load question history:', err.message);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;

    // Add user message to chat immediately
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.post('/student/ask', { question: text });
      const reply = res.answer || 'I could not find a specific statutory clause for that query. Please check official guidelines or your profile.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: reply,
          sources: res.sources || [],
        },
      ]);
    } catch (err) {
      console.error('Ask assistant error:', err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Unable to check statutory eligibility rules at the moment. Please try again or visit **My Profile**.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="panel panel-chat">
      <div>
        <h2 className="panel-title">AI Scholarship Assistant</h2>
        <p className="panel-sub">
          Instant guidance on statutory rules, eligibility clauses, and document needs.
        </p>
      </div>

      <div className="chat-window">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`chat-bubble-wrap ${m.role === 'user' ? 'chat-user' : 'chat-ai'}`}
          >
            {m.role === 'assistant' && (
              <div className="chat-avatar-ai">
                <StudentLogo />
              </div>
            )}
            <div
              className={`chat-bubble ${m.role === 'user' ? 'bubble-user' : 'bubble-ai'}`}
            >
              <div
                dangerouslySetInnerHTML={{
                  __html: m.text
                    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                    .replace(/\n/g, '<br />'),
                }}
              />
              {m.sources && m.sources.length > 0 && (
                <div
                  style={{
                    marginTop: '8px',
                    paddingTop: '6px',
                    borderTop: '1px solid rgba(0,0,0,0.08)',
                    fontSize: '0.75rem',
                    color: 'var(--color-muted)',
                  }}
                >
                  <span style={{ fontWeight: 600 }}>Sources: </span>
                  {m.sources.join('; ')}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="chat-bubble-wrap chat-ai">
            <div className="chat-avatar-ai">
              <StudentLogo />
            </div>
            <div className="chat-bubble bubble-ai" style={{ fontStyle: 'italic', color: 'var(--color-muted)' }}>
              Checking statutory eligibility rules…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-bar" style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
        <input
          type="text"
          className="search-input"
          style={{ flex: 1, padding: '12px 16px' }}
          placeholder="Ask a question about scholarship eligibility or rules…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          disabled={loading}
        />
        <button
          type="button"
          className="btn btn-primary"
          onClick={send}
          disabled={!input.trim() || loading}
        >
          {Icons.send}
          <span>{loading ? 'Thinking…' : 'Send'}</span>
        </button>
      </div>
    </div>
  );
}
