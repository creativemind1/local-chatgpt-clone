import { useState, useEffect, useRef } from 'react';
import Sidebar from './Sidebar.jsx';
import { useChatStream } from './useChatStream.js';

const API_BASE = 'http://localhost:3001';

export default function App() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  const { sendMessage, isStreaming, stopStreaming } = useChatStream(activeId);

  // Load conversation list on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/conversations`)
      .then((r) => r.json())
      .then((data) => {
        setConversations(data);
        if (data.length > 0) setActiveId(data[0].id);
      });
  }, []);

  // Load messages whenever the active conversation changes
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    fetch(`${API_BASE}/api/conversations/${activeId}/messages`)
      .then((r) => r.json())
      .then(setMessages);
  }, [activeId]);

  // Auto-scroll to bottom on new content
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleNewChat = async () => {
    const res = await fetch(`${API_BASE}/api/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New Chat' }),
    });
    const newConvo = await res.json();
    setConversations((prev) => [newConvo, ...prev]);
    setActiveId(newConvo.id);
  };

  const handleDelete = async (id) => {
    await fetch(`${API_BASE}/api/conversations/${id}`, { method: 'DELETE' });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) setActiveId(null);
  };

  const handleSend = () => {
    if (!input.trim() || !activeId || isStreaming) return;
    const text = input;
    setInput('');
    sendMessage(text, messages, setMessages);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="app">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={setActiveId}
        onNew={handleNewChat}
        onDelete={handleDelete}
      />
      <div className="chat-area">
        {!activeId ? (
          <div className="empty-state">Create a new chat to get started</div>
        ) : (
          <>
            <div className="messages">
              {messages.map((m, i) => (
                <div key={i} className={`message ${m.role}`}>
                  <div className="message-role">{m.role === 'user' ? 'You' : 'Mistral'}</div>
                  <div className="message-content">
                    {m.content || (isStreaming && i === messages.length - 1 ? '...' : '')}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
            <div className="input-area">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Send a message..."
                rows={2}
              />
              {isStreaming ? (
                <button className="stop-btn" onClick={stopStreaming}>Stop</button>
              ) : (
                <button className="send-btn" onClick={handleSend}>Send</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
