import { useState } from "react";
import api from "../api";
import Comments from "./Comments.jsx";

const STATUSES = [
  { id: "todo", label: "To Do" },
  { id: "inprogress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

export default function TaskView({ task, canEdit, onClose, onUpdated }) {
  const [status, setStatus] = useState(task.status);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true); setError("");
    try {
      await api.patch(`/tasks/${task._id}/move`, { status });
      onUpdated();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update");
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="view-top">
          {task.code && <span className="task-code">{task.code}</span>}
          <span className={`pri ${task.priority}`}>{task.priority}</span>
          {task.tags?.map((t) => <span className="tag" key={t}>{t}</span>)}
        </div>
        <h2 style={{ marginTop: 10 }}>{task.title}</h2>
        {task.description && <p className="view-desc">{task.description}</p>}

        <div className="view-meta">
          {task.assignee && (
            <div className="view-row">
              <span className="muted">Assigned to</span>
              <span className="assignee">
                <span className="avatar sm" style={{ background: task.assignee.avatarColor }}>
                  {task.assignee.name?.[0]?.toUpperCase()}
                </span>
                {task.assignee.name}
              </span>
            </div>
          )}
          {task.dueDate && (
            <div className="view-row">
              <span className="muted">Due</span>
              <span>{new Date(task.dueDate).toLocaleDateString()}</span>
            </div>
          )}
        </div>

        {error && <div className="alert">{error}</div>}

        {canEdit ? (
          <>
            {task.pendingStatus && (
              <div className="pending-note">
                ⏳ You already requested <b>{STATUSES.find((s) => s.id === task.pendingStatus)?.label}</b> — waiting for admin approval.
              </div>
            )}
            <label className="mini-label" style={{ marginTop: 18 }}>Request a status change</label>
            <div className="status-pills">
              {STATUSES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`status-pill ${status === s.id ? "on" : ""}`}
                  onClick={() => setStatus(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
              Your change is sent to the admin for approval before it updates.
            </p>
            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button className="btn-ghost" onClick={onClose}>Cancel</button>
              <button className="btn-primary" disabled={saving || status === task.status} onClick={save}>
                {saving ? "Sending…" : "Request change"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="view-row" style={{ marginTop: 18 }}>
              <span className="muted">Status</span>
              <span>{STATUSES.find((s) => s.id === task.status)?.label}</span>
            </div>
            <p className="muted" style={{ fontSize: 12.5, marginTop: 14 }}>
              This task belongs to a teammate — view only.
            </p>
            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button className="btn-primary" onClick={onClose}>Close</button>
            </div>
          </>
        )}

        <Comments taskId={task._id} />
      </div>
    </div>
  );
}
