import { useEffect, useMemo, useState } from "react";
import api from "../api";

const STATUS_LABELS = { todo: "To Do", inprogress: "In Progress", review: "Review", done: "Done" };

function startOfToday() {
  const d = new Date(); d.setHours(0, 0, 0, 0); return d;
}
function diffDays(due) {
  const d = new Date(due); d.setHours(0, 0, 0, 0);
  return Math.round((d - startOfToday()) / 86400000);
}
function fmt(d) {
  return new Date(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
function label(n) {
  if (n < 0) return { text: `${Math.abs(n)} day${Math.abs(n) !== 1 ? "s" : ""} overdue`, cls: "od" };
  if (n === 0) return { text: "Due today", cls: "today" };
  if (n === 1) return { text: "Due tomorrow", cls: "soon" };
  return { text: `in ${n} days`, cls: "later" };
}

const BUCKETS = [
  { id: "overdue", title: "⚠️ Overdue", test: (n) => n < 0 },
  { id: "today", title: "🔥 Today", test: (n) => n === 0 },
  { id: "tomorrow", title: "Tomorrow", test: (n) => n === 1 },
  { id: "week", title: "This week", test: (n) => n >= 2 && n <= 7 },
  { id: "later", title: "Later", test: (n) => n > 7 },
];

export default function Deadline() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/tasks").then(({ data }) => { setTasks(data); setLoading(false); });
  }, []);

  const { groups, noDate } = useMemo(() => {
    const active = tasks.filter((t) => t.status !== "done");
    const withDate = active.filter((t) => t.dueDate).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    const groups = {};
    BUCKETS.forEach((b) => (groups[b.id] = []));
    withDate.forEach((t) => {
      const n = diffDays(t.dueDate);
      const bucket = BUCKETS.find((b) => b.test(n));
      if (bucket) groups[bucket.id].push({ ...t, _days: n });
    });
    const noDate = active.filter((t) => !t.dueDate);
    return { groups, noDate };
  }, [tasks]);

  const total = Object.values(groups).reduce((a, g) => a + g.length, 0);
  const next = Object.values(groups).flat()[0];

  function Row({ t }) {
    const l = label(t._days);
    return (
      <div className="dl-row">
        <div className={`dl-badge ${l.cls}`}>{l.text}</div>
        <div className="dl-main">
          <div className="dl-top">
            {t.code && <span className="task-code">{t.code}</span>}
            <span className={`pri ${t.priority}`}>{t.priority}</span>
            <span className="dl-status">{STATUS_LABELS[t.status]}</span>
          </div>
          <h4>{t.title}</h4>
        </div>
        <div className="dl-right">
          <span className="dl-date">{fmt(t.dueDate)}</span>
          {t.assignee && (
            <span className="assignee">
              <span className="avatar sm" style={{ background: t.assignee.avatarColor }}>
                {t.assignee.name?.[0]?.toUpperCase()}
              </span>
              {t.assignee.name}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>Deadlines</h1>
          <p className="muted">
            {total} upcoming task{total !== 1 ? "s" : ""} with a due date
            {next && <> · next up: <b>{next.title}</b> ({label(next._days).text})</>}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="muted" style={{ padding: 40 }}>Loading…</div>
      ) : total === 0 ? (
        <div className="empty-state">No upcoming deadlines. You're all caught up 🎉</div>
      ) : (
        <div className="dl-wrap">
          {BUCKETS.map((b) =>
            groups[b.id].length > 0 ? (
              <section className="dl-bucket" key={b.id}>
                <div className={`dl-bucket-head ${b.id}`}>
                  {b.title} <span className="count">{groups[b.id].length}</span>
                </div>
                {groups[b.id].map((t) => <Row key={t._id} t={t} />)}
              </section>
            ) : null
          )}
        </div>
      )}

      {noDate.length > 0 && (
        <section className="dl-bucket" style={{ marginTop: 24 }}>
          <div className="dl-bucket-head nodate">No due date <span className="count">{noDate.length}</span></div>
          {noDate.map((t) => (
            <div className="dl-row" key={t._id}>
              <div className="dl-badge later">—</div>
              <div className="dl-main">
                <div className="dl-top">
                  {t.code && <span className="task-code">{t.code}</span>}
                  <span className={`pri ${t.priority}`}>{t.priority}</span>
                  <span className="dl-status">{STATUS_LABELS[t.status]}</span>
                </div>
                <h4>{t.title}</h4>
              </div>
              <div className="dl-right">
                {t.assignee && (
                  <span className="assignee">
                    <span className="avatar sm" style={{ background: t.assignee.avatarColor }}>
                      {t.assignee.name?.[0]?.toUpperCase()}
                    </span>
                    {t.assignee.name}
                  </span>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
