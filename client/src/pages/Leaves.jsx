import { useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

const TYPES = [
  { id: "casual", label: "Casual" },
  { id: "sick", label: "Sick" },
  { id: "wfh", label: "Work From Home" },
  { id: "unpaid", label: "Unpaid" },
  { id: "other", label: "Other" },
];

function fmt(d) {
  return new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
function days(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000) + 1;
}

export default function Leaves() {
  const { isAdmin } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ startDate: "", endDate: "", type: "casual", reason: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("all");
  const [toCancel, setToCancel] = useState(null);

  async function load() {
    const { data } = await api.get("/leaves");
    setLeaves(data);
  }
  useEffect(() => { load(); }, []);

  async function apply(e) {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      await api.post("/leaves", form);
      setModal(false);
      setForm({ startDate: "", endDate: "", type: "casual", reason: "" });
      load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not apply");
    } finally { setSaving(false); }
  }
  async function decide(id, action) {
    await api.patch(`/leaves/${id}/${action}`);
    load();
  }
  async function confirmCancel() {
    await api.delete(`/leaves/${toCancel._id}`);
    setToCancel(null);
    load();
  }

  const shown = filter === "all" ? leaves : leaves.filter((l) => l.status === filter);
  const pending = leaves.filter((l) => l.status === "pending").length;

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>{isAdmin ? "Leave Requests" : "My Leaves"}</h1>
          <p className="muted">
            {isAdmin ? `${leaves.length} requests · ${pending} pending` : "Apply for leave and track your requests"}
          </p>
        </div>
        <div className="board-actions">
          <select data-tour="leave-filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          {!isAdmin && <button className="btn-primary" data-tour="leave-apply" onClick={() => setModal(true)}>+ Apply for Leave</button>}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="empty-state">No leave requests yet.</div>
      ) : (
        <div className="leave-list">
          {shown.map((l) => (
            <div className="leave-card" key={l._id}>
              {isAdmin && (
                <span className="avatar" style={{ background: l.user?.avatarColor }}>
                  {l.user?.name?.[0]?.toUpperCase()}
                </span>
              )}
              <div className="leave-main">
                <div className="leave-top">
                  {isAdmin && <strong>{l.user?.name}</strong>}
                  <span className={`leave-type ${l.type}`}>{TYPES.find((t) => t.id === l.type)?.label}</span>
                  <span className={`status-badge ${l.status}`}>{l.status}</span>
                </div>
                <div className="leave-dates">
                  {fmt(l.startDate)} → {fmt(l.endDate)} <span className="muted">({days(l.startDate, l.endDate)} day{days(l.startDate, l.endDate) !== 1 ? "s" : ""})</span>
                </div>
                {l.reason && <p className="leave-reason">{l.reason}</p>}
                {l.decidedBy && <small className="muted">Decided by {l.decidedBy.name}</small>}
              </div>
              <div className="leave-actions">
                {isAdmin && l.status === "pending" && (
                  <>
                    <button className="btn-approve" onClick={() => decide(l._id, "approve")}>Approve</button>
                    <button className="btn-reject" onClick={() => decide(l._id, "reject")}>Reject</button>
                  </>
                )}
                {!isAdmin && l.status === "pending" && (
                  <button className="btn-danger" onClick={() => setToCancel(l)}>Cancel</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={apply}>
            <h2>Apply for Leave</h2>
            {error && <div className="alert">{error}</div>}
            <div className="row2">
              <div>
                <label>From</label>
                <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
              </div>
              <div>
                <label>To</label>
                <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
              </div>
            </div>
            <label>Type</label>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <label>Reason</label>
            <textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Short reason for your leave" />
            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={() => setModal(false)}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Submitting…" : "Submit request"}</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!toCancel}
        title="Cancel this leave request?"
        message="This pending request will be withdrawn."
        confirmLabel="Cancel request"
        onConfirm={confirmCancel}
        onCancel={() => setToCancel(null)}
      />
    </div>
  );
}
