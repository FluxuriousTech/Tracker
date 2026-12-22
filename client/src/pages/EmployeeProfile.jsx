import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";

const STATUS_LABELS = { todo: "To Do", inprogress: "In Progress", review: "Review", done: "Done" };

export default function EmployeeProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, user: me } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [pwReq, setPwReq] = useState(null);
  const [newPass, setNewPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [msg, setMsg] = useState("");
  const [offboard, setOffboard] = useState(false);     // show offboarding modal
  const [coworkers, setCoworkers] = useState([]);       // active users to reassign to
  const [taskAction, setTaskAction] = useState("unassign");
  const [reassignTo, setReassignTo] = useState("");
  const [busy, setBusy] = useState(false);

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

  async function openOffboard() {
    try {
      const { data: users } = await api.get("/users"); // active employees only
      setCoworkers(users.filter((u) => u._id !== id));
    } catch { setCoworkers([]); }
    setTaskAction("unassign");
    setReassignTo("");
    setOffboard(true);
  }

  async function confirmDeactivate() {
    setBusy(true); setMsg("");
    try {
      const body = { taskAction };
      if (taskAction === "reassign") body.reassignTo = reassignTo;
      await api.put(`/users/${id}/deactivate`, body);
      setOffboard(false);
      setMsg("Employee deactivated ✓");
      await load();
      setTimeout(() => setMsg(""), 2500);
    } catch (e) {
      setMsg(e.response?.data?.message || "Could not deactivate");
    } finally { setBusy(false); }
  }

  async function reactivate() {
    setBusy(true); setMsg("");
    try {
      await api.put(`/users/${id}/reactivate`);
      setMsg("Access restored ✓");
      await load();
      setTimeout(() => setMsg(""), 2500);
    } catch (e) {
      setMsg(e.response?.data?.message || "Could not reactivate");
    } finally { setBusy(false); }
  }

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
  const isSelf = me?._id === id;

  const STATS = [
    { label: "Total tasks", value: stats.total },
    { label: "In progress", value: stats.inprogress },
    { label: "Done", value: stats.done },
    { label: "Overdue", value: stats.overdue, danger: stats.overdue > 0 },
    { label: "Leaves taken", value: stats.leavesApproved },
    { label: "Days logged", value: stats.logsCount },
  ];

  const score = stats.performanceScore ?? 0;
  const scoreTone = score >= 75 ? "good" : score >= 55 ? "ok" : "low";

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

      {user.active === false && (
        <div className="ep-deactivated card-panel">
          <span>🚫 This account is <b>deactivated</b> — login is blocked{user.deactivatedAt ? ` (since ${new Date(user.deactivatedAt).toLocaleDateString()})` : ""}.</span>
          {isAdmin && (
            <button className="btn-primary sm" disabled={busy} onClick={reactivate}>Reactivate access</button>
          )}
        </div>
      )}

      {user.bio && <p className="ep-bio card-panel">{user.bio}</p>}

      {/* Performance snapshot */}
      <div className="ep-perf card-panel">
        <div className={`perf-score ${scoreTone}`}>
          <div className="perf-ring" style={{ "--pct": score }}>
            <span>{score}</span>
          </div>
          <div className="perf-label">
            <strong>{stats.performanceLabel || "—"}</strong>
            <small>Performance score</small>
          </div>
        </div>
        <div className="perf-metrics">
          <div className="perf-metric">
            <b>{stats.completionRate}%</b><span>Completion rate</span>
          </div>
          <div className="perf-metric">
            <b>{stats.onTimeRate === null ? "—" : stats.onTimeRate + "%"}</b>
            <span>On-time {stats.onTimeRate === null ? "(no data yet)" : `(${stats.onTimeTracked} tracked)`}</span>
          </div>
          <div className="perf-metric">
            <b className={stats.overdue > 0 ? "danger-num" : ""}>{stats.overdue}</b><span>Overdue now</span>
          </div>
          <div className="perf-metric">
            <b>{stats.daysSinceSeen === null ? "—" : stats.daysSinceSeen === 0 ? "Today" : stats.daysSinceSeen + "d"}</b>
            <span>Last active</span>
          </div>
        </div>
      </div>
      {isSelf && (
        <p className="muted" style={{ margin: "-6px 2px 10px", fontSize: 12.5 }}>
          This is how your work shows up to the team — keep tasks moving and on time to raise your score. 💪
        </p>
      )}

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
          {user.active !== false && !isSelf && (
            <button className="btn-danger" style={{ marginLeft: "auto" }} onClick={openOffboard}>
              Offboard / deactivate
            </button>
          )}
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

      {offboard && (
        <div className="modal-backdrop" onClick={() => setOffboard(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Offboard {user.name}?</h2>
            <p className="muted" style={{ marginTop: 4 }}>
              Their login will be blocked immediately. Their record and history are kept
              (you can reactivate later). Choose what happens to their open tasks:
            </p>

            <label className="checkline" style={{ marginTop: 14 }}>
              <input type="radio" name="ta" checked={taskAction === "unassign"} onChange={() => setTaskAction("unassign")} />
              Send their open tasks back to <b>Unassigned</b>
            </label>
            <label className="checkline" style={{ marginTop: 8 }}>
              <input type="radio" name="ta" checked={taskAction === "reassign"} onChange={() => setTaskAction("reassign")} />
              Reassign their open tasks to someone else
            </label>

            {taskAction === "reassign" && (
              <select
                style={{ marginTop: 10 }}
                value={reassignTo}
                onChange={(e) => setReassignTo(e.target.value)}
              >
                <option value="">Select a teammate…</option>
                {coworkers.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            )}

            <div className="modal-actions" style={{ marginTop: 20 }}>
              <div style={{ flex: 1 }} />
              <button className="btn-ghost" onClick={() => setOffboard(false)}>Cancel</button>
              <button
                className="btn-danger"
                disabled={busy || (taskAction === "reassign" && !reassignTo)}
                onClick={confirmDeactivate}
              >
                {busy ? "Working…" : "Deactivate account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
