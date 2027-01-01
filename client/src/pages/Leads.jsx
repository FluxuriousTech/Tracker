import { useEffect, useMemo, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import Spinner from "../components/Spinner.jsx";
import Icon from "../components/Icon.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import LeadImportModal from "../components/LeadImportModal.jsx";

const PRIORITIES = [
  { id: "call_first", label: "Call first", rank: 0 },
  { id: "good_chance", label: "Good chance to ask", rank: 1 },
  { id: "long_shot", label: "Long shot", rank: 2 },
];
const PRANK = { call_first: 0, good_chance: 1, long_shot: 2 };
const PLABEL = { call_first: "Call first", good_chance: "Good chance", long_shot: "Long shot" };

const STATUSES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal sent" },
  { id: "won", label: "Won 🎉" },
  { id: "lost", label: "Lost" },
];

const EMPTY = {
  company: "", name: "", email: "", phone: "", city: "",
  requirement: "", budget: "", deadline: "", priority: "good_chance",
  status: "new", source: "", notes: "",
};

function toInputDate(d) { return d ? new Date(d).toISOString().slice(0, 10) : ""; }
function fmtDate(d) {
  if (!d) return "";
  const x = new Date(d);
  if (isNaN(x.getTime())) return "";
  return `${String(x.getUTCDate()).padStart(2, "0")}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${x.getUTCFullYear()}`;
}
function deadlineState(d) {
  if (!d) return { label: "—" };
  const x = new Date(d); if (isNaN(x.getTime())) return { label: "—" };
  const today = new Date(); const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const d0 = Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
  const diff = Math.round((d0 - t0) / 86400000);
  if (diff < 0) return { label: fmtDate(d), closed: true };
  if (diff <= 3) return { label: fmtDate(d), soon: true };
  return { label: fmtDate(d) };
}
const deadlineSortVal = (d) => { const x = d ? new Date(d).getTime() : NaN; return isNaN(x) ? Infinity : x; };

export default function Leads() {
  const { user, isAdmin } = useAuth();
  const myId = user?._id || user?.id;

  const [leads, setLeads] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignedFilter, setAssignedFilter] = useState("all"); // all | mine | unassigned | <userId>
  const [sort, setSort] = useState({ key: "default", dir: 1 });

  const [selected, setSelected] = useState(() => new Set());
  const [bulkAssign, setBulkAssign] = useState("");

  const [detail, setDetail] = useState(null);     // lead shown in details modal
  const [formModal, setFormModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  async function load() {
    setLoading(true);
    const { data } = await api.get("/leads");
    setLeads(data);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!isAdmin) return;
    api.get("/users").then(({ data }) => setUsers(data)).catch(() => {});
  }, [isAdmin]);

  // ---- new / edit form ----
  function openNew() { setEditing(null); setForm(EMPTY); setError(""); setFormModal(true); }
  function openEdit(lead) {
    setEditing(lead);
    setForm({ ...EMPTY, ...lead, deadline: toInputDate(lead.deadline), priority: lead.priority || "good_chance" });
    setError(""); setFormModal(true);
  }
  async function save(e) {
    e.preventDefault();
    if (!form.company.trim()) { setError("Company is required"); return; }
    setSaving(true); setError("");
    const payload = { ...form, deadline: form.deadline || null };
    try {
      if (editing) await api.put(`/leads/${editing._id}`, payload);
      else await api.post("/leads", payload);
      setFormModal(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save lead");
    } finally { setSaving(false); }
  }

  // ---- inline updates (optimistic) ----
  async function patchLead(id, body) {
    try {
      const { data } = await api.put(`/leads/${id}`, body);
      setLeads((prev) => prev.map((l) => (l._id === id ? data : l)));
      setDetail((d) => (d && d._id === id ? data : d));
    } catch (err) { alert(err.response?.data?.message || "Update failed"); load(); }
  }
  async function pick(id) {
    try {
      const { data } = await api.put(`/leads/${id}/pick`);
      setLeads((prev) => prev.map((l) => (l._id === id ? data : l)));
      setDetail((d) => (d && d._id === id ? data : d));
    } catch (err) {
      alert(err.response?.data?.message || "Could not pick this lead");
      load();
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    await api.delete(`/leads/${toDelete._id}`);
    setToDelete(null); setDetail(null); load();
  }
  async function confirmBulkDelete() {
    await api.delete("/leads/bulk", { data: { ids: [...selected] } });
    setSelected(new Set()); setBulkDeleteOpen(false); load();
  }
  async function doBulkAssign() {
    if (!selected.size) return;
    await api.put("/leads/bulk-assign", { ids: [...selected], assignedTo: bulkAssign || null });
    setSelected(new Set()); setBulkAssign(""); load();
  }

  // ---- filter + sort ----
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (priorityFilter !== "all" && (l.priority || "good_chance") !== priorityFilter) return false;
      if (assignedFilter === "mine" && !(l.assignedTo && (l.assignedTo._id === myId))) return false;
      if (assignedFilter === "unassigned" && l.assignedTo) return false;
      if (assignedFilter !== "all" && assignedFilter !== "mine" && assignedFilter !== "unassigned") {
        if (!(l.assignedTo && l.assignedTo._id === assignedFilter)) return false;
      }
      if (q) {
        const hay = `${l.company} ${l.name} ${l.phone} ${l.city} ${l.requirement}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const cmp = (a, b) => {
      if (sort.key === "default") {
        const pr = (PRANK[a.priority] ?? 1) - (PRANK[b.priority] ?? 1);
        if (pr) return pr;
        return deadlineSortVal(a.deadline) - deadlineSortVal(b.deadline);
      }
      let av, bv;
      if (sort.key === "deadline") { av = deadlineSortVal(a.deadline); bv = deadlineSortVal(b.deadline); }
      else if (sort.key === "priority") { av = PRANK[a.priority] ?? 1; bv = PRANK[b.priority] ?? 1; }
      else { av = String(a[sort.key] || "").toLowerCase(); bv = String(b[sort.key] || "").toLowerCase(); }
      if (av < bv) return -1 * sort.dir;
      if (av > bv) return 1 * sort.dir;
      return 0;
    };
    return [...list].sort(cmp);
  }, [leads, search, statusFilter, priorityFilter, assignedFilter, sort, myId]);

  const stats = useMemo(() => ({
    total: leads.length,
    unassigned: leads.filter((l) => !l.assignedTo).length,
    mine: leads.filter((l) => l.assignedTo && l.assignedTo._id === myId).length,
    won: leads.filter((l) => l.status === "won").length,
    callFirst: leads.filter((l) => l.priority === "call_first" && !["won", "lost"].includes(l.status)).length,
  }), [leads, myId]);

  function toggleSort(key) {
    setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }));
  }
  function toggleSelect(id) {
    setSelected((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function toggleSelectAll() {
    setSelected((prev) => {
      const visibleIds = visible.map((l) => l._id);
      const allSel = visibleIds.every((id) => prev.has(id));
      return allSel ? new Set() : new Set(visibleIds);
    });
  }

  const canEditDetail = (l) => isAdmin || (l.assignedTo && l.assignedTo._id === myId);

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>Leads</h1>
          <p className="muted">Bulk-import, assign &amp; call · visible to admin + Sales team</p>
        </div>
        <div className="board-actions">
          {isAdmin && (
            <button className="btn-ghost with-icon" onClick={() => setImportOpen(true)}>
              <Icon name="send" size={15} /> Import leads
            </button>
          )}
          <button className="btn-primary with-icon" onClick={openNew}>
            <Icon name="plus" size={16} /> New Lead
          </button>
        </div>
      </div>

      <div className="teams-stats">
        <div className="tstat"><b>{stats.total}</b><span>Total</span></div>
        <div className="tstat"><b>{stats.callFirst}</b><span>📞 Call first</span></div>
        <div className="tstat"><b>{stats.unassigned}</b><span>Unassigned</span></div>
        <div className="tstat"><b>{stats.mine}</b><span>My leads</span></div>
        <div className="tstat"><b>{stats.won}</b><span>Won</span></div>
      </div>

      {/* Filters */}
      <div className="lead-filters">
        <div className="search-box">
          <Icon name="search" size={15} />
          <input placeholder="Search company, contact, phone, city…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All statuses</option>
          {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="all">All priorities</option>
          {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <select value={assignedFilter} onChange={(e) => setAssignedFilter(e.target.value)}>
          <option value="all">Everyone</option>
          <option value="mine">My leads</option>
          <option value="unassigned">Unassigned</option>
          {isAdmin && users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
        </select>
        <button
          className={`btn-ghost sm ${assignedFilter === "mine" ? "active" : ""}`}
          onClick={() => setAssignedFilter(assignedFilter === "mine" ? "all" : "mine")}
        >My leads</button>
      </div>

      {/* Admin bulk action bar */}
      {isAdmin && selected.size > 0 && (
        <div className="bulk-bar">
          <span>{selected.size} selected</span>
          <select value={bulkAssign} onChange={(e) => setBulkAssign(e.target.value)}>
            <option value="">Assign to…</option>
            <option value="__none">Unassign</option>
            {users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
          <button className="btn-ghost sm" onClick={() => doBulkAssign()} disabled={!bulkAssign}
            title="Assign selected">Apply</button>
          <button className="btn-danger sm" onClick={() => setBulkDeleteOpen(true)}>Delete selected</button>
          <button className="btn-ghost sm" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {loading ? (
        <Spinner full label="Loading leads…" />
      ) : visible.length === 0 ? (
        <div className="empty-col" style={{ marginTop: 24 }}>
          No leads match. {isAdmin ? <>Click <b>Import leads</b> or <b>New Lead</b>.</> : "Check back soon."}
        </div>
      ) : (
        <div className="leads-table-wrap">
          <table className="leads-table">
            <thead>
              <tr>
                {isAdmin && (
                  <th className="col-check">
                    <input type="checkbox"
                      checked={visible.length > 0 && visible.every((l) => selected.has(l._id))}
                      onChange={toggleSelectAll} />
                  </th>
                )}
                <th className="sortable" onClick={() => toggleSort("company")}>Company</th>
                <th>Contact</th>
                <th>Phone</th>
                <th>City</th>
                <th>Requirement</th>
                <th className="sortable" onClick={() => toggleSort("budget")}>Budget</th>
                <th className="sortable" onClick={() => toggleSort("deadline")}>Deadline</th>
                <th className="sortable" onClick={() => toggleSort("priority")}>Priority</th>
                <th className="sortable" onClick={() => toggleSort("status")}>Status</th>
                <th>Assigned</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => {
                const ds = deadlineState(l.deadline);
                const mine = l.assignedTo && l.assignedTo._id === myId;
                return (
                  <tr key={l._id} className="lead-row" onClick={() => setDetail(l)}>
                    {isAdmin && (
                      <td className="col-check" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.has(l._id)} onChange={() => toggleSelect(l._id)} />
                      </td>
                    )}
                    <td className="cell-strong">{l.company || "—"}</td>
                    <td>{l.name || "—"}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {l.phone ? <a className="tel" href={`tel:${l.phone}`}>{l.phone}</a> : "—"}
                    </td>
                    <td>{l.city || "—"}</td>
                    <td className="cell-clip" title={l.requirement}>{l.requirement || "—"}</td>
                    <td>{l.budget || "—"}</td>
                    <td className={ds.soon ? "dl-soon" : ds.closed ? "dl-closed" : ""}>
                      {ds.label}{ds.closed && <span className="closed-tag">Closed</span>}
                    </td>
                    <td><span className={`prio p-${l.priority || "good_chance"}`}>{PLABEL[l.priority] || "Good chance"}</span></td>
                    <td><span className={`lead-status-pill s-${l.status}`}>{STATUSES.find((s) => s.id === l.status)?.label || l.status}</span></td>
                    <td>{l.assignedTo ? <span className="assignee">{l.assignedTo.name}</span> : <span className="muted">—</span>}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {!l.assignedTo
                        ? <button className="btn-primary sm" onClick={() => pick(l._id)}>Pick</button>
                        : mine ? <span className="pill ok">Mine</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ---- Details modal ---- */}
      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="detail-head">
              <div>
                <h2>{detail.company || "—"}</h2>
                <p className="muted">{detail.name}{detail.city ? ` · ${detail.city}` : ""}</p>
              </div>
              <span className={`prio p-${detail.priority || "good_chance"}`}>{PLABEL[detail.priority] || "Good chance"}</span>
            </div>

            <div className="detail-grid">
              <div><label>Phone</label><div>{detail.phone ? <a className="tel" href={`tel:${detail.phone}`}>{detail.phone}</a> : "—"}</div></div>
              <div><label>Email</label><div>{detail.email ? <a href={`mailto:${detail.email}`}>{detail.email}</a> : "—"}</div></div>
              <div><label>Budget</label><div>{detail.budget || "—"}</div></div>
              <div><label>Deadline</label><div>{fmtDate(detail.deadline) || "—"}{deadlineState(detail.deadline).closed && <span className="closed-tag">Closed</span>}</div></div>
              <div className="span2"><label>Requirement</label><div>{detail.requirement || "—"}</div></div>
              <div><label>Source</label><div>{/^https?:\/\//.test(detail.source || "") ? <a href={detail.source} target="_blank" rel="noreferrer">link</a> : (detail.source || "—")}</div></div>
              <div><label>Assigned to</label><div>{detail.assignedTo?.name || "—"}</div></div>
            </div>

            {/* Work area: status / call notes / follow-up */}
            {canEditDetail(detail) ? (
              <div className="detail-work">
                <div className="row2">
                  <div>
                    <label>Status</label>
                    <select value={detail.status} onChange={(e) => patchLead(detail._id, { status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label>Next follow-up</label>
                    <input type="date" value={toInputDate(detail.nextFollowUpAt)}
                      onChange={(e) => patchLead(detail._id, { nextFollowUpAt: e.target.value || null })} />
                  </div>
                </div>
                <label>Call notes</label>
                <textarea rows={3} defaultValue={detail.callNotes}
                  onBlur={(e) => { if (e.target.value !== (detail.callNotes || "")) patchLead(detail._id, { callNotes: e.target.value }); }}
                  placeholder="What was said on the call…" />
                <div className="detail-actions">
                  <button className="btn-ghost sm" onClick={() => patchLead(detail._id, { lastCalledAt: new Date().toISOString() })}>
                    Mark called now
                  </button>
                  {detail.lastCalledAt && <span className="muted">Last called {fmtDate(detail.lastCalledAt)}</span>}
                </div>
                {detail.lastActionBy && (
                  <p className="muted sm">Last update by {detail.lastActionBy.name} · {fmtDate(detail.lastActionAt)}</p>
                )}
              </div>
            ) : (
              <div className="detail-work">
                {!detail.assignedTo
                  ? <button className="btn-primary" onClick={() => pick(detail._id)}>Pick this lead</button>
                  : <p className="muted">Assigned to {detail.assignedTo.name}. Only they (or an admin) can update it.</p>}
              </div>
            )}

            {/* Admin-only controls */}
            {isAdmin && (
              <div className="detail-admin">
                <div className="row2">
                  <div>
                    <label>Assign to</label>
                    <select value={detail.assignedTo?._id || ""} onChange={(e) => patchLead(detail._id, { assignedTo: e.target.value || null })}>
                      <option value="">— Unassigned —</option>
                      {users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label>Priority</label>
                    <select value={detail.priority || "good_chance"} onChange={(e) => patchLead(detail._id, { priority: e.target.value })}>
                      {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-actions">
              {isAdmin && <button className="btn-danger" onClick={() => setToDelete(detail)}>Delete</button>}
              <div style={{ flex: 1 }} />
              {isAdmin && <button className="btn-ghost" onClick={() => { const d = detail; setDetail(null); openEdit(d); }}>Edit all fields</button>}
              <button className="btn-primary" onClick={() => setDetail(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ---- New / Edit form ---- */}
      {formModal && (
        <div className="modal-backdrop" onClick={() => setFormModal(false)}>
          <form className="modal wide" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h2>{editing ? "Edit Lead" : "New Lead"}</h2>
            {error && <div className="alert">{error}</div>}

            <div className="row2">
              <div>
                <label>Company *</label>
                <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} required />
              </div>
              <div>
                <label>Contact person</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
            </div>
            <div className="row2">
              <div><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            </div>
            <div className="row2">
              <div><label>City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><label>Budget</label><input value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="e.g. ₹3.15 lakh" /></div>
            </div>
            <div className="row2">
              <div><label>Deadline</label><input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
              <div>
                <label>Priority</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </div>
            </div>
            <div className="row2">
              <div>
                <label>Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
              <div><label>Source</label><input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="Referral, link…" /></div>
            </div>

            <label>Requirement</label>
            <textarea rows={2} value={form.requirement} onChange={(e) => setForm({ ...form, requirement: e.target.value })} placeholder="What do they need?" />
            <label>Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Internal notes…" />

            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={() => setFormModal(false)}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save lead"}</button>
            </div>
          </form>
        </div>
      )}

      {importOpen && <LeadImportModal onClose={() => setImportOpen(false)} onDone={load} />}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete lead?"
        message={`"${toDelete?.company || ""}" will be permanently removed.`}
        confirmLabel="Delete lead"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selected.size} leads?`}
        message="The selected leads will be permanently removed."
        confirmLabel="Delete them"
        onConfirm={confirmBulkDelete}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </div>
  );
}
