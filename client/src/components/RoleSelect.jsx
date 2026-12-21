import { useEffect, useState } from "react";
import api from "../api";
import Icon from "./Icon.jsx";

// Dropdown of roles with an inline "add new role" option (admin can create).
export default function RoleSelect({ value, onChange, canAdd = true }) {
  const [roles, setRoles] = useState([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const { data } = await api.get("/roles");
      setRoles(data);
    } catch {
      setRoles([]);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function add() {
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const { data } = await api.post("/roles", { name: clean });
      await load();
      onChange(data.name);
      setName("");
      setAdding(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="role-select">
      <select
        value={value || ""}
        onChange={(e) => {
          if (e.target.value === "__add") setAdding(true);
          else onChange(e.target.value);
        }}
      >
        <option value="" disabled>Select a role…</option>
        {roles.map((r) => (
          <option key={r._id} value={r.name}>{r.name}</option>
        ))}
        {/* keep a custom/legacy value selectable even if it's not in the list */}
        {value && !roles.some((r) => r.name === value) && <option value={value}>{value}</option>}
        {canAdd && <option value="__add">➕ Add new role…</option>}
      </select>

      {adding && (
        <div className="role-add">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
            placeholder="e.g. QA Engineer"
          />
          <button type="button" className="btn-primary sm with-icon" onClick={add} disabled={busy || !name.trim()}>
            <Icon name="plus" size={14} /> Add
          </button>
          <button type="button" className="btn-ghost sm" onClick={() => { setAdding(false); setName(""); }}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
