import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FOCUSABLE, trapTarget } from '../../../pages/Booking/components/focusTrap';
import { sendAssistantMessage } from '../api/assistantApi';
import {
  MAX_MESSAGE_CHARS,
  errorText,
  loadMessages,
  parseReply,
  safeSources,
  saveMessages,
  suggestionsFor,
  toHistoryPayload
} from '../lib/chatModel';

const storage = () => (typeof window === 'undefined' ? null : window.sessionStorage);

/** Câu trả lời: chỉ đoạn văn, gạch đầu dòng, chữ đậm — React tự escape mọi ký tự (không HTML thô). */
function ReplyText({ text }) {
  return parseReply(text).map((block, i) =>
    block.type === 'ul' ? (
      <ul key={i} className="my-1.5 list-disc space-y-1 pl-5">
        {block.items.map((parts, j) => (
          <li key={j}>{parts.map((p, k) => (p.bold ? <strong key={k} className="font-bold text-slate-900 dark:text-white">{p.text}</strong> : <span key={k}>{p.text}</span>))}</li>
        ))}
      </ul>
    ) : (
      <p key={i} className="my-1.5 first:mt-0 last:mb-0">
        {block.parts.map((p, k) => (p.bold ? <strong key={k} className="font-bold text-slate-900 dark:text-white">{p.text}</strong> : <span key={k}>{p.text}</span>))}
      </p>
    )
  );
}

export default function AssistantPanel({ user, role, available, onClose }) {
  const userId = user && user.id;
  const [messages, setMessages] = useState(() => loadMessages(storage(), userId));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    saveMessages(storage(), userId, messages);
  }, [messages, userId]);

  useEffect(() => {
    if (inputRef.current) inputRef.current.focus();
  }, []);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, busy]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Tab' && panelRef.current) {
      const items = Array.from(panelRef.current.querySelectorAll(FOCUSABLE));
      const target = trapTarget(items, document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    }
  };

  const send = async (text) => {
    const message = String(text || '').trim();
    if (!message || busy) return;
    const history = toHistoryPayload(messages);
    setMessages((prev) => [...prev, { role: 'user', text: message }]);
    setDraft('');
    setBusy(true);
    try {
      const data = await sendAssistantMessage({ message, history });
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply || '', sources: safeSources(data.sources) }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', text: errorText(err), error: true }]);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.focus();
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    send(draft);
  };

  const onInputKey = (e) => {
    // Enter gửi, Shift+Enter xuống dòng.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  };

  const reset = () => {
    setMessages([]);
    setDraft('');
    if (inputRef.current) inputRef.current.focus();
  };

  const remaining = MAX_MESSAGE_CHARS - draft.length;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Trợ lý vận hành"
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 flex flex-col bg-white text-slate-700 dark:bg-slate-950 dark:text-slate-300 md:inset-auto md:bottom-6 md:right-6 md:h-[min(640px,calc(100vh-3rem))] md:w-[400px] md:rounded-3xl md:border md:border-slate-200 md:shadow-2xl md:shadow-slate-900/20 dark:md:border-slate-800"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">Trợ lý vận hành</h2>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">Chỉ đọc số liệu — không thay đổi gì trong hệ thống</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              Cuộc trò chuyện mới
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trợ lý"
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
          >
            ✕
          </button>
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {!available && (
          <p className="rounded-2xl border border-amber-500/30 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            Trợ lý đang tạm ngưng vì lỗi liên tục, có thể chưa trả lời được. Thử lại sau ít phút.
          </p>
        )}
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Hỏi về số liệu hôm nay, tồn kho, lịch đặt, tình trạng sân hoặc cách làm một nghiệp vụ. Mỗi câu trả lời có số liệu kèm link tới trang gốc để bạn kiểm.
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestionsFor(role).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold text-slate-700 hover:border-emerald-500/50 hover:bg-emerald-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-emerald-500/10"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-emerald-600 px-3.5 py-2 text-sm text-white dark:bg-emerald-500 dark:text-slate-950">{m.text}</p>
            </div>
          ) : (
            <div key={i} className="flex justify-start">
              <div
                className={`max-w-[90%] break-words rounded-2xl rounded-bl-md px-3.5 py-2 text-sm ${
                  m.error
                    ? 'border border-rose-500/30 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <ReplyText text={m.text} />
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2 text-[11px] dark:border-slate-800">
                    <span className="text-slate-500 dark:text-slate-400">Nguồn:</span>
                    {m.sources.map((s) => (
                      <Link
                        key={s.path}
                        to={s.path}
                        onClick={onClose}
                        className="rounded-full bg-white px-2 py-0.5 font-semibold text-emerald-700 hover:underline dark:bg-slate-950 dark:text-emerald-400"
                      >
                        {s.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
        {busy && (
          <p className="text-xs italic text-slate-500 dark:text-slate-400" role="status">
            Đang trả lời…
          </p>
        )}
      </div>

      <form onSubmit={onSubmit} className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-end gap-2">
          <label htmlFor="assistant-input" className="sr-only">
            Câu hỏi cho trợ lý
          </label>
          <textarea
            id="assistant-input"
            ref={inputRef}
            rows={2}
            value={draft}
            maxLength={MAX_MESSAGE_CHARS}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onInputKey}
            placeholder="Hỏi trợ lý…"
            className="min-h-[44px] flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="h-11 shrink-0 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            Gửi
          </button>
        </div>
        <p className="mt-1.5 flex justify-between gap-2 text-[10px] text-slate-400 dark:text-slate-500">
          <span>Trợ lý dùng AI miễn phí trên dữ liệu demo và có thể sai — bấm nguồn để kiểm.</span>
          {remaining < 100 && <span>{remaining}</span>}
        </p>
      </form>
    </div>
  );
}
