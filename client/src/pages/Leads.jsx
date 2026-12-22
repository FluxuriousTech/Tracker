import { useEffect, useMemo, useState } from "react";
import api from "../api";
import Spinner from "../components/Spinner.jsx";
import Icon from "../components/Icon.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

const PROJECT_TYPES = ["MVP / Prototype", "Web App", "Mobile App", "Website", "SaaS Platform", "Other"];
const BUDGETS = ["< ₹50k", "₹50k – ₹1L", "₹1L – ₹3L", "₹3L – ₹5L", "₹5L+", "Not sure yet"];
const TIMELINES = ["ASAP", "Within 1 month", "1–3 months", "3+ months", "Just exploring"];
const FUNDINGS = ["Bootstrapped", "Pre-seed / Seed funded", "Series A+", "Enterprise", "Personal / Side project"];
const SOURCES = ["Referral", "LinkedIn", "Instagram", "Google / SEO", "Upwork / Freelance", "Cold outreach", "Other"];

const STATUSES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal sent" },
  { id: "won", label: "Won 🎉" },
  { id: "lost", label: "Lost" },
];

const EMPTY = {
  name: "", email: "", phone: "", company: "",
  projectType: "", budget: "", timeline: "", funding: "",
  source: "", decisionMaker: false, description: "", notes: "",
};

function scoreClass(s) {
  if (s >= 65) return "hot";
  if (s >= 35) return "warm";
  return "cold";
}

export default function Leads() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");

  async function load() {
    setLoading(true);
    const { data } = await api.get("/leads");
    setLeads(data);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  function openNew() { setEditing(null); setForm(EMPTY); setError(""); setModal(true); }
  function openEdit(lead) {
    setEditing(lead);
    setForm({ ...EMPTY, ...lead });
    setError("");
    setModal(true);
  }

  async function save(e) {
    e.preventDefault();
    if (!form.name.trim()) { setError("Contact name is required"); return; }
    setSaving(true); setError("");
    try {
      if (editing) await api.put(`/leads/${editing._id}`, form);
      else await api.post("/leads", form);
      setModal(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save lead");
    } finally { setSaving(false); }
  }

  async function changeStatus(id, status) {
    setLeads((prev) => prev.map((l) => (l._id === id ? { ...l, status } : l)));
    try { await api.put(`/leads/${id}`, { status }); } catch { load(); }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    await api.delete(`/leads/${toDelete._id}`);
    setToDelete(null);
    load();
  }

  const visible = useMemo(
    () => (statusFilter === "all" ? leads : leads.filter((l) => l.status === statusFilter)),
    [leads, statusFilter]
  );

  const stats = useMemo(() => ({
    total: leads.length,
    new: leads.filter((l) => l.status === "new").length,
    qualified: leads.filter((l) => ["qualified", "proposal"].includes(l.status)).length,
    won: leads.filter((l) => l.status === "won").length,
    hot: leads.filter((l) => l.score >= 65 && !["won", "lost"].includes(l.status)).length,
  }), [leads]);

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>Leads</h1>
          <p className="muted">Capture &amp; qualify inbound and outbound leads · visible to admin + Sales team</p>
        </div>
        <div className="board-actions">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All statuses</option>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <button className="btn-primary with-icon" onClick={openNew}>
            <Icon name="plus" size={16} /> New Lead
          </button>
        </div>
      </div>

      <div className="teams-stats">
        <div className="tstat"><b>{stats.total}</b><span>Total</span></div>
        <div className="tstat"><b>{stats.new}</b><span>New</span></div>
        <div className="tstat"><b>{stats.qualified}</b><span>Qualified</span></div>
        <div className="tstat"><b>{stats.hot}</b><span>🔥 Hot</span></div>
        <div className="tstat"><b>{stats.won}</b><span>Won</span></div>
      </div>

      {loading ? (
        <Spinner full label="Loading leads…" />
      ) : visible.length === 0 ? (
        <div className="empty-col" style={{ marginTop: 24 }}>
          No leads yet. Click <b>New Lead</b> to add your first one.
        </div>
      ) : (
        <div className="leads-grid">
          {visible.map((lead) => (
            <div className={`lead-card ${scoreClass(lead.score)}`} key={lead._id}>
              <div className="lead-top">
                <span className={`lead-score ${scoreClass(lead.score)}`} title="Qualification score">
                  {lead.score}
                </span>
                <div className="lead-id">
                  <strong>{lead.name}</strong>
                  <small>{lead.company || "—"}</small>
                </div>
                <button className="card-del" title="Delete lead" onClick={() => setToDelete(lead)}>
                  <Icon name="trash" size={15} />
                </button>
              </div>

              <div className="lead-meta">
                {lead.projectType && <span className="tag">{lead.projectType}</span>}
                {lead.budget && <span className="tag">{lead.budget}</span>}
                {lead.timeline && <span className="tag">{lead.timeline}</span>}
                {lead.decisionMaker && <span className="tag dm">Decision-maker</span>}
              </div>

              {(lead.email || lead.phone) && (
                <div className="lead-contact">
                  {lead.email && <a href={`mailto:${lead.email}`}>{lead.email}</a>}
                  {lead.phone && <a href={`tel:${lead.phone}`}>{lead.phone}</a>}
                </div>
              )}

              {lead.description && <p className="lead-desc">{lead.description}</p>}

              <div className="lead-foot">
                <select
                  className={`lead-status s-${lead.status}`}
                  value={lead.status}
                  onChange={(e) => changeStatus(lead._id, e.target.value)}
                >
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                <button className="btn-ghost sm" onClick={() => openEdit(lead)}>Edit</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <form className="modal wide" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h2>{editing ? "Edit Lead" : "New Lead"}</h2>
            {error && <div className="alert">{error}</div>}

            <div className="row2">
              <div>
                <label>Contact name *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label>Company</label>
                <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              </div>
            </div>

            <div className="row2">
              <div>
                <label>Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label>Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
            </div>

            <div className="row2">
              <div>
                <label>Project type</label>
                <select value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value })}>
                  <option value="">Select…</option>
                  {PROJECT_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label>Budget</label>
                <select value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })}>
                  <option value="">Select…</option>
                  {BUDGETS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            </div>

            <div className="row2">
              <div>
                <label>Timeline</label>
                <select value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })}>
                  <option value="">Select…</option>
                  {TIMELINES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label>Funding stage</label>
                <select value={form.funding} onChange={(e) => setForm({ ...form, funding: e.target.value })}>
                  <option value="">Select…</option>
                  {FUNDINGS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            </div>

            <div className="row2">
              <div>
                <label>Source</label>
                <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                  <option value="">Select…</option>
                  {SOURCES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label>Decision-maker?</label>
                <label className="checkline">
                  <input
                    type="checkbox"
                    checked={form.decisionMaker}
                    onChange={(e) => setForm({ ...form, decisionMaker: e.target.checked })}
                  />
                  This contact can approve the budget
                </label>
              </div>
            </div>

            <label>Project details</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What do they want to build? Key context…"
            />

            <label>Internal notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Follow-up reminders, call summary…"
            />

            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={() => setModal(false)}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save lead"}</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete lead?"
        message={`"${toDelete?.name || ""}" will be permanently removed.`}
        confirmLabel="Delete lead"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
