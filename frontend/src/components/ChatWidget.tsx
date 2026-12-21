import React, { useState } from 'react';
import { API_BASE } from '../hooks/useLandingData';
import { CloseIcon, SparkChatIcon } from './Marks';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  mode?: 'database' | 'dokumen' | 'hybrid';
  sitasi?: { judul: string; sumber: string }[];
}

export const ChatWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Halo. Tanyakan kondisi PM2.5 wilayah di Pulau Jawa atau konsep ambang BMKG/ISPU dan metodologi model.',
    },
  ]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nextHistory = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok) throw new Error('Chat unavailable');
      const data = (await res.json()) as {
        answer: string;
        mode?: 'database' | 'dokumen' | 'hybrid';
        sitasi?: { judul: string; sumber: string }[];
      };
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer, mode: data.mode, sitasi: data.sitasi },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Asisten belum aktif atau gagal menjawab. Coba lagi nanti.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          className="btn btn--solid chat-fab"
          onClick={() => setOpen(true)}
        >
          <SparkChatIcon size={16} />
          Tanya AirGuard
        </button>
      )}
      {open && (
        <aside className="chat-drawer" aria-label="Asisten Tanya AirGuard">
          <div className="chat-drawer__head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="brand__mark" style={{ width: 28, height: 28 }}>
                <SparkChatIcon size={15} />
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Tanya AirGuard</div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--faint)' }}>
                  Hybrid RAG · angka dari database
                </div>
              </div>
            </div>
            <button
              type="button"
              className="map-detail__close"
              aria-label="Tutup asisten"
              onClick={() => setOpen(false)}
            >
              <CloseIcon size={14} />
            </button>
          </div>
          <div className="chat-drawer__body">
            {messages.length === 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[
                  'Wilayah mana yang Tidak Sehat besok?',
                  'Berapa PM2.5 di Kudus H+1?',
                  'Bagaimana ambang BMKG/ISPU?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="btn btn--ghost btn--sm"
                    style={{ fontSize: 11.5 }}
                    onClick={() => sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`mock-bubble ${
                  m.role === 'user' ? 'mock-bubble--user' : 'mock-bubble--bot-light'
                }`}
              >
                {m.mode && (
                  <span className={`rag-route${m.mode === 'dokumen' ? ' rag-route--doc' : ''}`}>
                    {m.mode === 'database'
                      ? 'QUERY DATABASE'
                      : m.mode === 'hybrid'
                        ? 'HYBRID'
                        : 'RAG DOKUMEN'}
                  </span>
                )}
                <div>{m.content}</div>
                {m.sitasi && m.sitasi.length > 0 && (
                  <div className="mono" style={{ fontSize: 10, marginTop: 4, color: 'var(--teal)' }}>
                    {m.sitasi.map((s, i) => `[${i + 1}] ${s.judul}`).join(' · ')}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                Mengambil jawaban…
              </div>
            )}
          </div>
          <form
            className="chat-drawer__foot"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
          >
            <input
              className="pill-input"
              placeholder="Tanya wilayah atau konsep…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn--solid btn--sm"
              disabled={!input.trim() || sending}
            >
              Kirim
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
