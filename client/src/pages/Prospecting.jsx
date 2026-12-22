import { useEffect, useMemo, useState } from "react";
import api from "../api";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";

const DEFAULT_SUBJECT = "Quick idea for {{company}}";
const DEFAULT_BODY = `Hi {{firstName}},

I came across {{company}} and had a quick idea on how you could ship/improve your product faster.

We're Fluxurious Tech — we build MVPs and web/mobile apps for founders, fast. Happy to share a 2-minute mockup if useful.

Would you be open to a quick chat?

Best,
Team Fluxurious
team@fluxurioustech.com`;

export default function Prospecting() {
  const [status, setStatus] = useState(null);
  const [domain, setDomain] = useState("");
  const [finding, setFinding] = useState(false);
  const [findErr, setFindErr] = useState("");
  const [contacts, setContacts] = useState([]); // { email, name, company, position, leadId?, checked }
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState("");
  const [savingMsg, setSavingMsg] = useState("");

  async function loadStatus() {
    try { const { data } = await api.get("/prospecting/status"); setStatus(data); } catch {}
  }
  useEffect(() => { loadStatus(); }, []);

  const checked = useMemo(() => contacts.filter((c) => c.checked), [contacts]);

  function mergeContacts(incoming) {
    setContacts((prev) => {
      const seen = new Set(prev.map((c) => c.email));
      const add = incoming.filter((c) => c.email && !seen.has(c.email));
      return [...prev, ...add.map((c) => ({ ...c, checked: true }))];
    });
  }

  async function find() {
    if (!domain.trim()) return;
    setFinding(true); setFindErr("");
    try {
      const { data } = await api.get(`/prospecting/find?domain=${encodeURIComponent(domain.trim())}`);
      if (!data.emails?.length) setFindErr("No emails found for that domain.");
      mergeContacts(data.emails || []);
    } catch (e) {
      setFindErr(e.response?.data?.message || "Lookup failed");
    } finally { setFinding(false); }
  }

  async function loadLeads() {
    try {
      const { data } = await api.get("/leads");
      const withEmail = data.filter((l) => l.email).map((l) => ({
        email: l.email, name: l.name, company: l.company, position: l.projectType, leadId: l._id,
      }));
      mergeContacts(withEmail);
    } catch {}
  }

  function toggle(email) {
    setContacts((prev) => prev.map((c) => (c.email === email ? { ...c, checked: !c.checked } : c)));
  }
  function toggleAll(val) {
    setContacts((prev) => prev.map((c) => ({ ...c, checked: val })));
  }
  function remove(email) {
    setContacts((prev) => prev.filter((c) => c.email !== email));
  }

  async function saveLeads() {
    if (!checked.length) return;
    setSavingMsg("");
    try {
      const { data } = await api.post("/prospecting/save", { leads: checked });
      setSavingMsg(`Saved ${data.saved} to your leads ✓`);
      setTimeout(() => setSavingMsg(""), 2500);
    } catch (e) {
      setSavingMsg(e.response?.data?.message || "Could not save");
    }
  }

  async function send() {
    if (!checked.length) { setSendMsg("Select at least one recipient."); return; }
    setSending(true); setSendMsg("");
    try {
      const recipients = checked.map((c) => ({ email: c.email, name: c.name, company: c.company, leadId: c.leadId }));
      const { data } = await api.post("/prospecting/send", { subject, body, recipients });
      setSendMsg(`✅ Sent ${data.sent}${data.failed ? `, ${data.failed} failed` : ""}${data.skipped ? ` · ${data.skipped} skipped (daily cap)` : ""}. Today: ${data.sentToday}/${data.cappedAt}.`);
      loadStatus();
    } catch (e) {
      setSendMsg(e.response?.data?.message || "Send failed");
    } finally { setSending(false); }
  }

  const finderOn = status?.finderConfigured;
  const senderOn = status?.senderConfigured;

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>Prospecting</h1>
          <p className="muted">Find business emails, personalize, and send outreach · admin + Sales only</p>
        </div>
        {status && (
          <div className="prospect-usage">
            Sent today: <b>{status.sentToday}</b> / {status.dailyCap}
          </div>
        )}
      </div>

      {/* Config warnings */}
      {status && (!finderOn || !senderOn) && (
        <div className="alert" style={{ marginBottom: 16 }}>
          {!finderOn && <div>⚙️ Email finder not connected — add <b>HUNTER_API_KEY</b> in Render env to enable “Find emails”.</div>}
          {!senderOn && <div>⚙️ Email sending not connected — add <b>SMTP_*</b> env vars in Render to enable sending.</div>}
        </div>
      )}

      <div className="prospect-cols">
        {/* Find panel */}
        <section className="card-panel">
          <h3>1 · Find emails</h3>
          <p className="muted" style={{ fontSize: 13 }}>Enter a company website to pull its public business emails.</p>
          <div className="prospect-find">
            <input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && find()}
              placeholder="e.g. stripe.com"
              disabled={!finderOn}
            />
            <button className="btn-primary with-icon" onClick={find} disabled={finding || !finderOn}>
              {finding ? <Spinner /> : <Icon name="search" size={16} />} Find
            </button>
          </div>
          {findErr && <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>{findErr}</div>}
          <div style={{ marginTop: 12 }}>
            <button className="btn-ghost sm" onClick={loadLeads}>+ Add my saved leads</button>
          </div>
        </section>

        {/* Compose panel */}
        <section className="card-panel">
          <h3>2 · Compose</h3>
          <p className="muted" style={{ fontSize: 13 }}>
            Use <code>{"{{firstName}}"}</code>, <code>{"{{name}}"}</code>, <code>{"{{company}}"}</code> — filled per recipient.
          </p>
          <label>Subject</label>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
          <label>Message</label>
          <textarea rows={9} value={body} onChange={(e) => setBody(e.target.value)} />
        </section>
      </div>

      {/* Recipients */}
      <section className="card-panel" style={{ marginTop: 16 }}>
        <div className="prospect-rec-head">
          <h3>3 · Recipients ({checked.length} selected)</h3>
          <div className="prospect-rec-actions">
            <button className="btn-ghost sm" onClick={() => toggleAll(true)}>Select all</button>
            <button className="btn-ghost sm" onClick={() => toggleAll(false)}>Clear</button>
            <button className="btn-ghost sm" onClick={saveLeads} disabled={!checked.length}>Save selected as leads</button>
            {savingMsg && <span className="ok-msg">{savingMsg}</span>}
          </div>
        </div>

        {contacts.length === 0 ? (
          <div className="empty-col">Find emails or add saved leads to build your list.</div>
        ) : (
          <div className="prospect-list">
            {contacts.map((c) => (
              <label className={`prospect-row ${c.checked ? "on" : ""}`} key={c.email}>
                <input type="checkbox" checked={c.checked} onChange={() => toggle(c.email)} />
                <span className="pr-name">{c.name || "—"}</span>
                <span className="pr-email">{c.email}</span>
                <span className="pr-co">{c.company || ""}{c.position ? ` · ${c.position}` : ""}</span>
                <button className="pr-x" onClick={(e) => { e.preventDefault(); remove(c.email); }} title="Remove">✕</button>
              </label>
            ))}
          </div>
        )}

        <div className="modal-actions" style={{ marginTop: 16 }}>
          {sendMsg && <span className="muted" style={{ fontSize: 13 }}>{sendMsg}</span>}
          <div style={{ flex: 1 }} />
          <button className="btn-primary with-icon" onClick={send} disabled={sending || !senderOn || !checked.length}>
            {sending ? <Spinner /> : <Icon name="send" size={16} />} Send to {checked.length}
          </button>
        </div>
      </section>
    </div>
  );
}
