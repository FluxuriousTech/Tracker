import { useEffect, useMemo, useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import TaskModal from "../components/TaskModal.jsx";
import TaskView from "../components/TaskView.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import Spinner from "../components/Spinner.jsx";
import Icon from "../components/Icon.jsx";

const COLUMNS = [
  { id: "todo", title: "To Do" },
  { id: "inprogress", title: "In Progress" },
  { id: "review", title: "Review" },
  { id: "done", title: "Done" },
];
const STATUS_LABELS = { todo: "To Do", inprogress: "In Progress", review: "Review", done: "Done" };

export default function Board() {
  const { user, isAdmin } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toDelete, setToDelete] = useState(null);
  const [viewTask, setViewTask] = useState(null);

  const ownTask = (task) => task.assignee?._id === user?._id;

  async function load() {
    setLoading(true);
    const [t, u] = await Promise.all([api.get("/tasks"), api.get("/users")]);
    setTasks(t.data);
    setEmployees(u.data);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const visible = useMemo(() => {
    let v = filter === "all" ? tasks : tasks.filter((t) => t.assignee?._id === filter);
    const q = search.trim().toLowerCase();
    if (q) {
      v = v.filter(
        (t) =>
          (t.code || "").toLowerCase().includes(q) ||
          (t.title || "").toLowerCase().includes(q) ||
          (t.assignee?.name || "").toLowerCase().includes(q)
      );
    }
    return v;
  }, [tasks, filter, search]);

  // Admin gets a leading "Unassigned Tasks" column
  const columns = isAdmin
    ? [{ id: "unassigned", title: "Unassigned Tasks" }, ...COLUMNS]
    : COLUMNS;

  const byColumn = (status) => {
    if (status === "unassigned") return visible.filter((t) => !t.assignee).sort((a, b) => a.order - b.order);
    return visible
      .filter((t) => t.status === status && (!isAdmin || t.assignee))
      .sort((a, b) => a.order - b.order);
  };

  async function onDragEnd(result) {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index)
      return;

    const moved = tasks.find((t) => t._id === draggableId);
    if (!moved) return;
    const target = destination.droppableId;

    if (isAdmin) {
      // Dropped onto the Unassigned column -> remove the assignee
      if (target === "unassigned") {
        if (!moved.assignee) return;
        setTasks((prev) => prev.map((t) => (t._id === draggableId ? { ...t, assignee: null } : t)));
        try {
          await api.put(`/tasks/${draggableId}`, { assignee: "" });
        } catch {
          load();
        }
        return;
      }
      // Normal status change applies immediately
      setTasks((prev) =>
        prev.map((t) => (t._id === draggableId ? { ...t, status: target, order: destination.index, pendingStatus: null, requestedBy: null } : t))
      );
      try {
        await api.patch(`/tasks/${draggableId}/move`, { status: target, order: destination.index });
      } catch {
        load();
      }
      return;
    }

    // Employee: can only act on own tasks, and changes become a pending request
    if (!ownTask(moved)) return;
    if (target === moved.status) return; // dropped in same column

    // The card stays in place; we just flag it as pending approval
    setTasks((prev) =>
      prev.map((t) =>
        t._id === draggableId
          ? { ...t, pendingStatus: target, requestedBy: { name: user.name, avatarColor: user.avatarColor } }
          : t
      )
    );
    try {
      await api.patch(`/tasks/${draggableId}/move`, { status: target });
    } catch {
      load();
    }
  }

  function openNew() { setEditing(null); setModalOpen(true); }
  function openCard(task) {
    if (isAdmin) { setEditing(task); setModalOpen(true); }
    else { setViewTask(task); }
  }

  async function handleSaved() { setModalOpen(false); await load(); }
  function handleDelete(id) {
    const task = tasks.find((t) => t._id === id);
    setModalOpen(false);
    setToDelete(task || { _id: id, title: "this task" });
  }
  async function confirmDeleteTask() {
    if (!toDelete) return;
    await api.delete(`/tasks/${toDelete._id}`);
    setToDelete(null);
    load();
  }
  async function approveReq(id, e) {
    e?.stopPropagation();
    await api.patch(`/tasks/${id}/approve`);
    load();
  }
  async function rejectReq(id, e) {
    e?.stopPropagation();
    await api.patch(`/tasks/${id}/reject`);
    load();
  }

  const pendingCount = tasks.filter((t) => t.pendingStatus).length;

  const counts = columns.reduce((acc, c) => {
    acc[c.id] = byColumn(c.id).length;
    return acc;
  }, {});

  return (
    <div className="page">
      <div className="board-head">
        <div>
          <h1>
            {isAdmin ? "Team Board" : user?.team?.name ? `${user.team.name} Board` : "My Tasks"}
          </h1>
          <p className="muted">
            {isAdmin
              ? `${visible.length} task${visible.length !== 1 ? "s" : ""} · ${counts.done || 0} done`
              : "Drag your own tasks to request a status change · admin approves it"}
          </p>
          {isAdmin && pendingCount > 0 && (
            <span className="pending-pill">{pendingCount} pending approval{pendingCount !== 1 ? "s" : ""}</span>
          )}
        </div>
        <div className="board-actions">
          <div className="search-wrap">
            <Icon name="search" size={16} className="search-ico" />
            <input
              className="board-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, title, assignee…"
            />
          </div>
          <select data-tour="filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All employees</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>{e.name}</option>
            ))}
          </select>
          {isAdmin && (
            <button className="btn-primary with-icon" data-tour="new-task" onClick={openNew}>
              <Icon name="plus" size={16} /> New Task
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <Spinner full label="Loading board…" />
      ) : (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="columns" data-tour="columns">
            {columns.map((col) => (
              <Droppable droppableId={col.id} key={col.id}>
                {(provided, snapshot) => (
                  <div
                    className={`column ${col.id === "unassigned" ? "col-unassigned" : ""} ${snapshot.isDraggingOver ? "over" : ""}`}
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                  >
                    <div className="column-head">
                      <span className={`dot ${col.id}`}></span>
                      {col.title}
                      <span className="count">{counts[col.id]}</span>
                    </div>
                    {byColumn(col.id).map((task, index) => (
                      <Draggable
                        draggableId={task._id}
                        index={index}
                        key={task._id}
                        isDragDisabled={(!isAdmin && !ownTask(task)) || (isAdmin && !task.assignee)}
                      >
                        {(prov, snap) => (
                          <div
                            className={`card ${snap.isDragging ? "dragging" : ""} ${!isAdmin && !ownTask(task) ? "readonly" : ""} ${!isAdmin && ownTask(task) ? "mine" : ""}`}
                            ref={prov.innerRef}
                            {...prov.draggableProps}
                            {...prov.dragHandleProps}
                            onClick={() => openCard(task)}
                          >
                            <div className="card-top">
                              {task.code && <span className="task-code">{task.code}</span>}
                              <span className={`pri ${task.priority}`}>{task.priority}</span>
                              {task.tags?.map((tg) => <span className="tag" key={tg}>{tg}</span>)}
                              {isAdmin && (
                                <button
                                  className="card-del"
                                  title="Delete task"
                                  onClick={(e) => { e.stopPropagation(); setToDelete(task); }}
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
                                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                    <path d="M10 11v6M14 11v6" />
                                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                                  </svg>
                                </button>
                              )}
                            </div>
                            <h4>{task.title}</h4>
                            {task.description && <p className="card-desc">{task.description}</p>}
                            <div className="card-foot">
                              {task.assignee ? (
                                <span className="assignee">
                                  <span className="avatar sm" style={{ background: task.assignee.avatarColor }}>
                                    {task.assignee.name?.[0]?.toUpperCase()}
                                  </span>
                                  {task.assignee.name}
                                </span>
                              ) : (
                                <span className="assignee muted">Unassigned</span>
                              )}
                              {task.dueDate && (
                                <span className="due">
                                  {new Date(task.dueDate).toLocaleDateString()}
                                </span>
                              )}
                            </div>

                            {task.pendingStatus && (
                              <div className="pending" onClick={(e) => e.stopPropagation()}>
                                <div className="pending-text">
                                  <span className="pending-dot" />
                                  {isAdmin ? (
                                    <>Move to <b>{STATUS_LABELS[task.pendingStatus]}</b> — requested by {task.requestedBy?.name || "employee"}</>
                                  ) : (
                                    <>Awaiting approval → <b>{STATUS_LABELS[task.pendingStatus]}</b></>
                                  )}
                                </div>
                                {isAdmin && (
                                  <div className="pending-actions">
                                    <button className="btn-approve" onClick={(e) => approveReq(task._id, e)}>Approve</button>
                                    <button className="btn-reject" onClick={(e) => rejectReq(task._id, e)}>Reject</button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                    {byColumn(col.id).length === 0 && (
                      <div className="empty-col">
                        {col.id === "unassigned" ? "No unassigned tasks 🎉" : "Drop tasks here"}
                      </div>
                    )}
                    {col.id === "unassigned" && byColumn("unassigned").length > 0 && (
                      <div className="col-hint">Click a card to assign it to someone</div>
                    )}
                  </div>
                )}
              </Droppable>
            ))}
          </div>
        </DragDropContext>
      )}

      {modalOpen && (
        <TaskModal
          task={editing}
          employees={employees}
          onClose={() => setModalOpen(false)}
          onSaved={handleSaved}
          onDelete={handleDelete}
        />
      )}

      {viewTask && (
        <TaskView
          task={viewTask}
          canEdit={ownTask(viewTask)}
          onClose={() => setViewTask(null)}
          onUpdated={() => { setViewTask(null); load(); }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete task?"
        message={`"${toDelete?.title || ""}" will be permanently deleted. This can't be undone.`}
        confirmLabel="Delete task"
        onConfirm={confirmDeleteTask}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
