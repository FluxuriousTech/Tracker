import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";

function timeAgo(d) {
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(d).toLocaleDateString();
}

const ICON = {
  task_request: "📋", task_decision: "✅", task_assigned: "📌",
  leave_request: "🏖️", leave_decision: "🏖️", comment: "💬",
  mention: "💬", password_request: "🔑", password_done: "🔑", info: "🔔",
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);

  async function loadCount() {
    try { const { data } = await api.get("/notifications/count"); setCount(data.count); } catch {}
  }
  async function loadList() {
    try { const { data } = await api.get("/notifications"); setItems(data); } catch {}
  }

  useEffect(() => {
    loadCount();
    const t = setInterval(loadCount, 25000);
    return () => clearInterval(t);
  }, []);

  // close on outside click
  useEffect(() => {
    function onClick(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) await loadList();
  }
  async function markAll() {
    await api.patch("/notifications/read-all");
    setCount(0);
    loadList();
  }
  async function openItem(n) {
    if (!n.read) { await api.patch(`/notifications/${n._id}/read`); loadCount(); }
    setOpen(false);
    navigate(n.link || "/");
  }

  return (
    <div className="bell-wrap" ref={ref}>
      <button className="bell" onClick={toggle} title="Notifications" aria-label="Notifications">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {count > 0 && <span className="bell-badge">{count > 9 ? "9+" : count}</span>}
      </button>

      {open && (
        <div className="bell-menu">
          <div className="bell-head">
            <strong>Notifications</strong>
            <button className="bell-clear" onClick={markAll}>Mark all read</button>
          </div>
          <div className="bell-list">
            {items.length === 0 ? (
              <p className="muted" style={{ padding: 16, fontSize: 13 }}>You're all caught up 🎉</p>
            ) : (
              items.map((n) => (
                <button key={n._id} className={`bell-item ${n.read ? "" : "unread"}`} onClick={() => openItem(n)}>
                  <span className="bell-ico">{ICON[n.type] || "🔔"}</span>
                  <span className="bell-text">{n.text}</span>
                  <span className="bell-time">{timeAgo(n.createdAt)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
