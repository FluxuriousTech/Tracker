import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import api from "../api";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import Avatar from "../components/Avatar.jsx";
import RoleSelect from "../components/RoleSelect.jsx";
import BuildTag from "../components/BuildTag.jsx";

const TEAM_COLORS = ["#5b4bd8", "#e0567a", "#2fa98c", "#e08a2f", "#3a7bd5", "#9b59b6", "#16a085"];

export default function Teams() {
  const navigate = useNavigate();
  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);

  const [empModal, setEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [empForm, setEmpForm] = useState({ name: "", email: "", password: "", designation: "", role: "employee", team: "" });

  const [teamModal, setTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [teamForm, setTeamForm] = useState({ name: "", color: TEAM_COLORS[0], description: "" });

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [empToRemove, setEmpToRemove] = useState(null);
  const [teamToRemove, setTeamToRemove] = useState(null);

  async function load() {
    const [t, u, tk] = await Promise.all([api.get("/teams"), api.get("/users?all=1"), api.get("/tasks")]);
    setTeams(t.data);
    setEmployees(u.data);
    setTasks(tk.data);
  }
  useEffect(() => { load(); }, []);

  // Live presence: refresh who's online every 30s + tick the clock so the
  // "online / last seen" labels stay accurate without a page reload.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const refresh = setInterval(() => {
      api.get("/users?all=1").then((u) => setEmployees(u.data)).catch(() => {});
    }, 30000);
    const tick = setInterval(() => setNow(Date.now()), 20000);
    return () => { clearInterval(refresh); clearInterval(tick); };
  }, []);

  // Online if the employee pinged within the last 90s (heartbeat fires every 45s).
  const presence = (emp) => {
    if (!emp.lastSeen) return { online: false, label: "Never signed in" };
    const diff = now - new Date(emp.lastSeen).getTime();
    if (diff < 90 * 1000) return { online: true, label: "Online now" };
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return { online: false, label: `Last seen ${mins || 1}m ago` };
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return { online: false, label: `Last seen ${hrs}h ago` };
    return { online: false, label: `Last seen ${Math.floor(hrs / 24)}d ago` };
  };

  const taskCount = (id) => tasks.filter((t) => t.assignee?._id === id).length;
  const doneCount = (id) => tasks.filter((t) => t.assignee?._id === id && t.status === "done").length;

  const teamId = (e) => e.team?._id || e.team || "none";

  const grouped = useMemo(() => {
    const map = { none: [] };
    teams.forEach((t) => (map[t._id] = []));
    employees.forEach((e) => {
      const key = teamId(e);
      if (!map[key]) map[key] = [];
      map[key].push(e);
    });
    return map;
  }, [teams, employees]);

  // ----- drag & drop: move an employee into another team -----
  async function onDragEnd(result) {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId) return;

    const destTeam = destination.droppableId === "none" ? null : destination.droppableId;
    const destTeamObj = teams.find((t) => t._id === destTeam) || null;

    // Optimistic update
    setEmployees((prev) =>
      prev.map((e) =>
        e._id === draggableId
          ? { ...e, team: destTeamObj ? { _id: destTeamObj._id, name: destTeamObj.name, color: destTeamObj.color } : null }
          : e
      )
    );
    try {
      await api.put(`/users/${draggableId}`, { team: destTeam });
    } catch {
      load(); // revert on failure
    }
  }

  // ----- employee actions -----
  function openNewEmp(tid = "") {
    setEditingEmp(null);
    setEmpForm({ name: "", email: "", password: "", designation: "", role: "employee", team: tid });
    setError(""); setEmpModal(true);
  }
  function openEditEmp(emp) {
    setEditingEmp(emp);
    setEmpForm({ name: emp.name, email: emp.email, password: "", designation: emp.designation, role: emp.role, team: teamId(emp) === "none" ? "" : teamId(emp) });
    setError(""); setEmpModal(true);
  }
  async function saveEmp(e) {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      const payload = { ...empForm, team: empForm.team || null };
      if (editingEmp) {
        if (!payload.password) delete payload.password;
        await api.put(`/users/${editingEmp._id}`, payload);
      } else {
        await api.post("/users", payload);
      }
      setEmpModal(false); load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save");
    } finally { setSaving(false); }
  }
  async function confirmRemoveEmp() {
    await api.delete(`/users/${empToRemove._id}`);
    setEmpToRemove(null); load();
  }

  // ----- team actions -----
  function openNewTeam() {
    setEditingTeam(null);
    setTeamForm({ name: "", color: TEAM_COLORS[Math.floor(Math.random() * TEAM_COLORS.length)], description: "" });
    setError(""); setTeamModal(true);
  }
  function openEditTeam(team) {
    setEditingTeam(team);
    setTeamForm({ name: team.name, color: team.color, description: team.description || "" });
    setError(""); setTeamModal(true);
  }
  async function saveTeam(e) {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      if (editingTeam) await api.put(`/teams/${editingTeam._id}`, teamForm);
      else await api.post("/teams", teamForm);
      setTeamModal(false); load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save team");
    } finally { setSaving(false); }
  }
  async function confirmRemoveTeam() {
    await api.delete(`/teams/${teamToRemove._id}`);
    setTeamToRemove(null); load();
  }

  function MemberCard({ emp, index }) {
    const total = taskCount(emp._id);
    const done = doneCount(emp._id);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const pres = presence(emp);
    return (
      <Draggable draggableId={emp._id} index={index}>
        {(prov, snap) => (
          <div
            className={`member ${snap.isDragging ? "dragging" : ""} ${emp.active === false ? "deactivated" : ""}`}
            ref={prov.innerRef}
            {...prov.draggableProps}
            {...prov.dragHandleProps}
          >
            <div className="member-head member-head-link" onClick={() => navigate(`/employee/${emp._id}`)} title="View profile">
              <div className="avatar-presence">
                <Avatar user={emp} size="lg" />
                {emp.active === false
                  ? <span className="presence-dot off" title="Deactivated" />
                  : <span className={`presence-dot ${pres.online ? "on" : "off"}`} title={pres.label} />}
              </div>
              <div className="member-id">
                <strong>{emp.name}</strong>
                <small>{emp.designation}</small>
                {emp.active === false ? (
                  <span className="presence-label off">🚫 Deactivated</span>
                ) : (
                  <span className={`presence-label ${pres.online ? "on" : "off"}`}>
                    <span className={`presence-dot sm ${pres.online ? "on" : "off"}`} />
                    {pres.label}
                  </span>
                )}
              </div>
              <span className={`role-badge ${emp.role}`}>{emp.role}</span>
            </div>

            <div className="member-prog">
              <div className="member-prog-top">
                <span>{done}/{total} tasks done</span>
                <span>{pct}%</span>
              </div>
              <div className="member-bar"><i style={{ width: `${pct}%` }} /></div>
            </div>

            <div className="member-actions">
              <button className="btn-ghost sm" onClick={() => openEditEmp(emp)}>Edit</button>
              <button className="btn-danger sm" onClick={() => setEmpToRemove(emp)}>Remove</button>
              <span className="drag-grip" title="Drag to another team">⠿</span>
            </div>
          </div>
        )}
      </Draggable>
    );
  }

  function TeamDrop({ id, members, color, children }) {
    return (
      <Droppable droppableId={id} direction="horizontal">
        {(provided, snapshot) => (
          <div
            className={`emp-grid droppable ${snapshot.isDraggingOver ? "over" : ""}`}
            ref={provided.innerRef}
            {...provided.droppableProps}
            style={snapshot.isDraggingOver ? { outlineColor: color } : undefined}
          >
            {members.map((emp, i) => <MemberCard key={emp._id} emp={emp} index={i} />)}
            {provided.placeholder}
            {members.length === 0 && !snapshot.isDraggingOver && (
              <div className="team-empty">{children}</div>
            )}
          </div>
        )}
      </Droppable>
    );
  }

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>Teams <BuildTag /></h1>
          <p className="muted">{teams.length} teams · {employees.length} people · drag a card to move someone</p>
        </div>
        <div className="board-actions">
          <button className="btn-ghost" data-tour="add-team" onClick={openNewTeam}>+ Add Team</button>
          <button className="btn-primary" data-tour="add-emp" onClick={() => openNewEmp()}>+ Add Employee</button>
        </div>
      </div>

      <div className="teams-stats">
        <div className="tstat"><b>{teams.length}</b><span>Teams</span></div>
        <div className="tstat"><b>{employees.length}</b><span>People</span></div>
        <div className="tstat"><b>{(grouped.none || []).length}</b><span>Unassigned</span></div>
      </div>

      <DragDropContext onDragEnd={onDragEnd}>
        {teams.map((team) => {
          const members = grouped[team._id] || [];
          return (
            <section className="team-block" key={team._id}>
              <div className="team-head" style={{ background: team.color }}>
                <div className="team-head-info">
                  <h2>{team.name}</h2>
                  {team.description && <small>{team.description}</small>}
                </div>
                <div className="team-head-right">
                  <div className="avatar-stack">
                    {members.slice(0, 5).map((m) => (
                      <Avatar key={m._id} user={m} size="sm" className="stacked" />
                    ))}
                    {members.length > 5 && <span className="avatar sm stacked more">+{members.length - 5}</span>}
                    {members.length === 0 && <span className="team-empty-pill">No members yet</span>}
                  </div>
                  <div className="team-head-actions">
                    <button className="team-btn" onClick={() => openNewEmp(team._id)}>+ Member</button>
                    <button className="team-btn" onClick={() => openEditTeam(team)}>Edit</button>
                    <button className="team-btn danger" onClick={() => setTeamToRemove(team)}>Delete</button>
                  </div>
                </div>
              </div>
              <TeamDrop id={team._id} members={members} color={team.color}>
                Drag team members here
              </TeamDrop>
            </section>
          );
        })}

        {/* Unassigned - always a drop target */}
        <section className="team-block">
          <div className="team-head unassigned-head">
            <div className="team-head-info">
              <h2>Unassigned</h2>
              <small>Not in any team yet · drag people here to remove them from a team</small>
            </div>
            <span className="team-count-pill">{(grouped.none || []).length} people</span>
          </div>
          <TeamDrop id="none" members={grouped.none || []} color="#c9c5d6">
            Drag people here to remove them from a team
          </TeamDrop>
        </section>
      </DragDropContext>

      {/* Employee modal */}
      {empModal && (
        <div className="modal-backdrop" onClick={() => setEmpModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveEmp}>
            <h2>{editingEmp ? "Edit Employee" : "Add Employee"}</h2>
            {error && <div className="alert">{error}</div>}
            <label>Full name</label>
            <input value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} required />
            <label>Email</label>
            <input type="email" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} required />
            <label>{editingEmp ? "New password (leave blank to keep)" : "Password"}</label>
            <input type="text" value={empForm.password} onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })} required={!editingEmp} />
            <div className="row2">
              <div>
                <label>Role</label>
                <RoleSelect value={empForm.designation} onChange={(v) => setEmpForm({ ...empForm, designation: v })} />
              </div>
              <div>
                <label>Access Level</label>
                <select value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })}>
                  <option value="employee">Employee</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <label>Team</label>
            <select value={empForm.team} onChange={(e) => setEmpForm({ ...empForm, team: e.target.value })}>
              <option value="">Unassigned</option>
              {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={() => setEmpModal(false)}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Team modal */}
      {teamModal && (
        <div className="modal-backdrop" onClick={() => setTeamModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveTeam}>
            <h2>{editingTeam ? "Edit Team" : "Add Team"}</h2>
            {error && <div className="alert">{error}</div>}
            <label>Team name</label>
            <input value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} placeholder="Development" required />
            <label>Description</label>
            <input value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} placeholder="What this team does" />
            <label>Colour</label>
            <div className="color-row">
              {TEAM_COLORS.map((c) => (
                <button type="button" key={c}
                  className={`swatch ${teamForm.color === c ? "on" : ""}`}
                  style={{ background: c }}
                  onClick={() => setTeamForm({ ...teamForm, color: c })} />
              ))}
            </div>
            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={() => setTeamModal(false)}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!empToRemove}
        title={`Remove ${empToRemove?.name || ""}?`}
        message="Their account will be deleted and any tasks assigned to them will be moved to Unassigned."
        confirmLabel="Remove employee"
        onConfirm={confirmRemoveEmp}
        onCancel={() => setEmpToRemove(null)}
      />
      <ConfirmDialog
        open={!!teamToRemove}
        title={`Delete ${teamToRemove?.name || ""}?`}
        message="The team will be removed. Its members stay, but become Unassigned."
        confirmLabel="Delete team"
        onConfirm={confirmRemoveTeam}
        onCancel={() => setTeamToRemove(null)}
      />
    </div>
  );
}
