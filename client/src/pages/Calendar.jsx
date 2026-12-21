import { useEffect, useMemo, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function ymd(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function todayKey() {
  const n = new Date();
  return ymd(n.getFullYear(), n.getMonth(), n.getDate());
}

export default function Calendar() {
  const { user, isAdmin } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [logs, setLogs] = useState({});           // date -> log
  const [employees, setEmployees] = useState([]);
  const [viewUser, setViewUser] = useState(user._id); // whose calendar we're viewing
  const [selected, setSelected] = useState(null); // date key being edited/viewed
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const monthStr = `${year}-${String(month + 1).padStart(2, "0")}`;
  const editable = viewUser === user._id; // you can only edit your own calendar

  async function loadEmployees() {
    if (!isAdmin) return;
    const { data } = await api.get("/users");
    setEmployees(data);
  }
  async function loadLogs() {
    const params = { month: monthStr };
    if (isAdmin && viewUser) params.user = viewUser;
    const { data } = await api.get("/worklogs", { params });
    const map = {};
    data.forEach((l) => (map[l.date] = l));
    setLogs(map);
  }
  useEffect(() => { loadEmployees(); }, []);
  useEffect(() => { loadLogs(); }, [monthStr, viewUser]);

  const cells = useMemo(() => {
    const first = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const arr = [];
    for (let i = 0; i < first; i++) arr.push(null);
    for (let d = 1; d <= days; d++) arr.push(d);
    return arr;
  }, [year, month]);

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1);
  }

  function openDay(d) {
    const key = ymd(year, month, d);
    setSelected(key);
    setDraft(logs[key]?.content || "");
  }
  async function saveDay() {
    setSaving(true);
    try {
      await api.post("/worklogs", { date: selected, content: draft });
      setSelected(null);
      loadLogs();
    } finally { setSaving(false); }
  }
  async function clearDay() {
    const existing = logs[selected];
    if (existing?._id) await api.delete(`/worklogs/${existing._id}`);
    setSelected(null);
    loadLogs();
  }

  const filledCount = Object.values(logs).filter((l) => l.content?.trim()).length;

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>Daily Work Log</h1>
          <p className="muted">
            {editable ? "Click a day and write what you worked on" : "Viewing a teammate's log (read-only)"}
            {" · "}{filledCount} day{filledCount !== 1 ? "s" : ""} logged this month
          </p>
        </div>
        <div className="board-actions">
          {isAdmin && (
            <select data-tour="cal-user" value={viewUser} onChange={(e) => setViewUser(e.target.value)}>
              <option value={user._id}>My calendar</option>
              {employees.filter((e) => e._id !== user._id).map((e) => (
                <option key={e._id} value={e._id}>{e.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="cal-wrap" data-tour="cal-wrap">
        <div className="cal-head">
          <button className="btn-ghost sm" onClick={prevMonth}>‹</button>
          <h2>{MONTHS[month]} {year}</h2>
          <button className="btn-ghost sm" onClick={nextMonth}>›</button>
        </div>
        <div className="cal-grid cal-weekdays">
          {WEEKDAYS.map((w) => <div key={w} className="cal-weekday">{w}</div>)}
        </div>
        <div className="cal-grid">
          {cells.map((d, i) => {
            if (!d) return <div key={`b${i}`} className="cal-cell empty" />;
            const key = ymd(year, month, d);
            const log = logs[key];
            const isToday = key === todayKey();
            const has = log?.content?.trim();
            return (
              <div
                key={key}
                className={`cal-cell ${isToday ? "today" : ""} ${has ? "has" : ""}`}
                onClick={() => openDay(d)}
              >
                <span className="cal-date">{d}</span>
                {has ? <span className="cal-preview">{log.content}</span> : (
                  isToday && editable && <span className="cal-add">+ Add update</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{new Date(selected).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</h2>
            {editable ? (
              <>
                <label>What did you work on?</label>
                <textarea
                  rows={6}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="e.g. Finished the client landing page hero, fixed 3 bugs, had a call with the design team…"
                  autoFocus
                />
                <div className="modal-actions">
                  {logs[selected]?._id && (
                    <button className="btn-danger" onClick={clearDay}>Clear</button>
                  )}
                  <div style={{ flex: 1 }} />
                  <button className="btn-ghost" onClick={() => setSelected(null)}>Cancel</button>
                  <button className="btn-primary" disabled={saving} onClick={saveDay}>
                    {saving ? "Saving…" : "Save update"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="view-desc">{logs[selected]?.content || "No update logged for this day."}</p>
                <div className="modal-actions">
                  <div style={{ flex: 1 }} />
                  <button className="btn-primary" onClick={() => setSelected(null)}>Close</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
