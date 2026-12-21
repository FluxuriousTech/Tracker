import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";

const STATUS_LABELS = { todo: "To Do", inprogress: "In Progress", review: "Review", done: "Done" };

export default function EmployeeProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [pwReq, setPwReq] = useState(null);
  const [newPass, setNewPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      const { data } = await api.get(`/users/${id}/profile`);
      setData(data);
    } catch (e) {
      setErr(e.response?.data?.message || "Could not load profile");
    }
  }
  async function loadPwReq() {
    if (!isAdmin) return;
    try {
      const { data } = await api.get("/password-requests");
      setPwReq(data.find((r) => r.user?._id === id) || null);
    } catch {}
  }
  useEffect(() => { load(); loadPwReq(); /* eslint-disable-next-line */ }, [id]);

  async function setPassword(e) {
    e.preventDefault();
    setMsg("");
    try {
      if (pwReq) {
        await api.post(`/password-requests/${pwReq._id}/resolve`, { password: newPass });
      } else {
        await api.put(`/users/${id}`, { password: newPass });
      }
      setMsg("Password updated ✓");
      setNewPass(""); setShowPass(false); setPwReq(null);
      setTimeout(() => setMsg(""), 2500);
    } catch (e2) {
      setMsg(e2.response?.data?.message || "Could not set password");
    }
  }

  if (err) return <div className="page"><div className="empty-state">{err}</div></div>;
  if (!data) return <div className="page"><p className="muted" style={{ padding: 40 }}>Loading…</p></div>;

  const { user, tasks, leaves, logs, stats } = data;

  const STATS = [
    { label: "Total tasks", value: stats.total },
    { label: "In progress", value: stats.inprogress },
    { label: "Done", value: stats.done },
    { label: "Overdue", value: stats.overdue, danger: stats.overdue > 0 },
    { label: "Leaves taken", value: stats.leavesApproved },
    { label: "Days logged", value: stats.logsCount },
  ];

  return (
    <div className="page">
      <button className="btn-ghost sm" style={{ marginBottom: 16 }} onClick={() => navigate(-1)}>← Back</button>

      <div className="ep-header card-panel">
        <Avatar user={user} size="xl" />
        <div className="ep-id">
          <h1>{user.name}</h1>
          <p className="muted">{user.designation}</p>
          <div className="ep-badges">
            <span className={`role-badge ${user.role}`}>{user.role}</span>
            {user.team && <span className="leave-type" style={{ background: user.team.color + "22", color: user.team.color }}>{user.team.name}</span>}
          </div>
        </div>
        <div className="ep-contact">
          <div><span className="muted">Email</span><b>{user.email}</b></div>
          {user.phone && <div><span className="muted">Phone</span><b>{user.phone}</b></div>}
        </div>
      </div>

      {user.bio && <p className="ep-bio card-panel">{user.bio}</p>}

      {isAdmin && (
        <div className="card-panel ep-pw">
          {pwReq && <div className="pending-note" style={{ marginBottom: 12 }}>🔑 {user.name} requested a password reset.</div>}
          {!showPass ? (
            <button className="btn-ghost" onClick={() => setShowPass(true)}>
              {pwReq ? "Set a new password" : "Reset this user's password"}
            </button>
          ) : (
            <form className="ep-pw-form" onSubmit={setPassword}>
              <input value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="New password" required />
              <button className="btn-primary" type="submit">Save</button>
              <button className="btn-ghost" type="button" onClick={() => { setShowPass(false); setNewPass(""); }}>Cancel</button>
            </form>
          )}
          {msg && <span className="ok-msg" style={{ marginLeft: 10 }}>{msg}</span>}
        </div>
      )}

      <div className="ep-stats">
        {STATS.map((s) => (
          <div className="ep-stat" key={s.label}>
            <b className={s.danger ? "danger-num" : ""}>{s.value}</b>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      <div className="ep-cols">
        <section className="card-panel">
          <h3>Tasks ({tasks.length})</h3>
          <div className="ep-list">
            {tasks.length === 0 ? <p className="muted">No tasks assigned.</p> :
              tasks.map((t) => (
                <div className="ep-task" key={t._id}>
                  {t.code && <span className="task-code">{t.code}</span>}
                  <span className="ep-task-title">{t.title}</span>
                  <span className="dl-status">{STATUS_LABELS[t.status]}</span>
                </div>
              ))}
          </div>
        </section>

        <section className="card-panel">
          <h3>Leaves ({leaves.length})</h3>
          <div className="ep-list">
            {leaves.length === 0 ? <p className="muted">No leave records.</p> :
              leaves.map((l) => (
                <div className="ep-task" key={l._id}>
                  <span className="ep-task-title">{l.startDate} → {l.endDate}</span>
                  <span className={`status-badge ${l.status}`}>{l.status}</span>
                </div>
              ))}
          </div>
        </section>

        <section className="card-panel">
          <h3>Recent work logs</h3>
          <div className="ep-list">
            {logs.length === 0 ? <p className="muted">No logs yet.</p> :
              logs.map((lg) => (
                <div className="ep-log" key={lg._id}>
                  <b>{new Date(lg.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</b>
                  <span>{lg.content || <i className="muted">—</i>}</span>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
