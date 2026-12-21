import { useState } from "react";
import api from "../api";
import Comments from "./Comments.jsx";

const STATUSES = [
  { id: "todo", label: "To Do" },
  { id: "inprogress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

export default function TaskModal({ task, employees, onClose, onSaved, onDelete }) {
  const editing = !!task;
  const [form, setForm] = useState({
    title: task?.title || "",
    description: task?.description || "",
    status: task?.status || "todo",
    priority: task?.priority || "medium",
    assignee: task?.assignee?._id || "",
    dueDate: task?.dueDate ? task.dueDate.slice(0, 10) : "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      ...form,
      assignee: form.assignee || null,
      dueDate: form.dueDate || null,
    };
    // New tasks always start in "To Do"
    if (!editing) payload.status = "todo";
    try {
      if (editing) await api.put(`/tasks/${task._id}`, payload);
      else await api.post("/tasks", payload);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save task");
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2>
          {editing ? "Edit Task" : "New Task"}
          {editing && task.code && <span className="task-code" style={{ marginLeft: 10 }}>{task.code}</span>}
        </h2>
        {error && <div className="alert">{error}</div>}

        <label>Title</label>
        <input value={form.title} onChange={(e) => set("title", e.target.value)} required />

        <label>Description</label>
        <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} />

        {editing ? (
          <div className="row2">
            <div>
              <label>Status</label>
              <select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label>Priority</label>
              <select value={form.priority} onChange={(e) => set("priority", e.target.value)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
        ) : (
          <>
            <label>Priority</label>
            <select value={form.priority} onChange={(e) => set("priority", e.target.value)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </>
        )}

        <div className="row2">
          <div>
            <label>Assign to</label>
            <select value={form.assignee} onChange={(e) => set("assignee", e.target.value)}>
              <option value="">Unassigned</option>
              {employees.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}
            </select>
          </div>
          <div>
            <label>Due date</label>
            <input type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </div>
        </div>

        <div className="modal-actions">
          {editing && (
            <button type="button" className="btn-danger" onClick={() => onDelete(task._id)}>
              Delete
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : editing ? "Save Changes" : "Create Task"}
          </button>
        </div>

        {editing && <Comments taskId={task._id} />}
      </form>
    </div>
  );
}
