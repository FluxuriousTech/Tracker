import { useEffect, useRef, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import Avatar from "./Avatar.jsx";
import Spinner from "./Spinner.jsx";
import Icon from "./Icon.jsx";

function timeAgo(d) {
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(d).toLocaleDateString();
}

export default function Comments({ taskId }) {
  const { user, isAdmin } = useAuth();
  const [list, setList] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [people, setPeople] = useState([]);
  const [mentioned, setMentioned] = useState([]);
  const [showMent, setShowMent] = useState(false);
  const [query, setQuery] = useState("");
  const caretRef = useRef(0);
  const endRef = useRef(null);

  async function load() {
    try { const { data } = await api.get(`/tasks/${taskId}/comments`); setList(data); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    load();
    api.get("/users").then(({ data }) => setPeople(data)).catch(() => {});
    /* eslint-disable-next-line */
  }, [taskId]);

  function onChange(e) {
    const val = e.target.value;
    const caret = e.target.selectionStart;
    caretRef.current = caret;
    setText(val);
    const m = val.slice(0, caret).match(/@(\w*)$/);
    if (m) { setQuery(m[1].toLowerCase()); setShowMent(true); }
    else setShowMent(false);
  }

  function pickMention(p) {
    const caret = caretRef.current;
    const before = text.slice(0, caret).replace(/@(\w*)$/, `@${p.name} `);
    const after = text.slice(caret);
    setText(before + after);
    setShowMent(false);
    setMentioned((prev) => (prev.some((x) => x._id === p._id) ? prev : [...prev, { _id: p._id, name: p.name }]));
  }

  const suggestions = people
    .filter((p) => p._id !== user._id && p.name.toLowerCase().includes(query))
    .slice(0, 6);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const mentions = [...new Set(mentioned.filter((m) => text.includes(`@${m.name}`)).map((m) => m._id))];
    setSending(true);
    try {
      await api.post(`/tasks/${taskId}/comments`, { text, mentions });
      setText(""); setMentioned([]);
      await load();
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } finally { setSending(false); }
  }
  async function del(id) { await api.delete(`/comments/${id}`); load(); }

  // Render @mentions in bold
  function renderText(t) {
    const parts = t.split(/(@[\w]+(?:\s[\w]+)?)/g);
    return parts.map((p, i) =>
      p.startsWith("@") ? <b key={i} className="mention">{p}</b> : <span key={i}>{p}</span>
    );
  }

  return (
    <div className="comments">
      <div className="comments-head">Comments <span className="c-count">{list.length}</span></div>

      <div className="comments-list">
        {loading ? (
          <Spinner full label="Loading comments…" />
        ) : list.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>No comments yet. Start the conversation 👇</p>
        ) : (
          list.map((c) => {
            const mine = c.author?._id === user._id;
            return (
              <div className="comment" key={c._id}>
                <Avatar user={c.author} size="sm" />
                <div className="comment-body">
                  <div className="comment-meta">
                    <strong>{c.author?.name}</strong>
                    {c.author?.role === "admin" && <span className="c-admin">Admin</span>}
                    <span className="muted">· {timeAgo(c.createdAt)}</span>
                    {(mine || isAdmin) && <button className="c-del" onClick={() => del(c._id)} title="Delete">×</button>}
                  </div>
                  <p className="comment-text">{renderText(c.text)}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form className="comment-form" onSubmit={send}>
        <div className="comment-input-wrap">
          <input value={text} onChange={onChange} placeholder="Write a comment… use @ to mention" />
          {showMent && suggestions.length > 0 && (
            <div className="mention-menu">
              {suggestions.map((p) => (
                <button type="button" key={p._id} className="mention-opt" onClick={() => pickMention(p)}>
                  <Avatar user={p} size="sm" />
                  <span>{p.name}</span>
                  <small className="muted">{p.designation}</small>
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="btn-primary with-icon" disabled={sending || !text.trim()}>
          {sending ? <Spinner size={15} /> : <><Icon name="send" size={15} /> Send</>}
        </button>
      </form>
    </div>
  );
}
