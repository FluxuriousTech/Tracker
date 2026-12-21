import { useRef, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";
import RoleSelect from "../components/RoleSelect.jsx";

const COLORS = ["#5b4bd8", "#e0567a", "#2fa98c", "#e08a2f", "#3a7bd5", "#9b59b6", "#16a085"];

// Resize an image file to a small square data URL
function resizeImage(file, size = 128) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        const min = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Profile() {
  const { user, updateUser, isAdmin } = useAuth();
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    name: user.name || "", designation: user.designation || "",
    phone: user.phone || "", bio: user.bio || "",
    avatarColor: user.avatarColor || COLORS[0], avatarUrl: user.avatarUrl || "",
  });
  const [savedMsg, setSavedMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  // password
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  async function pickImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImage(file);
    setForm((f) => ({ ...f, avatarUrl: dataUrl }));
  }

  async function saveProfile(e) {
    e.preventDefault();
    setSaving(true); setErr(""); setSavedMsg("");
    try {
      const { data } = await api.put("/auth/profile", form);
      updateUser(data.user);
      setSavedMsg("Profile updated ✓");
      setTimeout(() => setSavedMsg(""), 2500);
    } catch (e2) {
      setErr(e2.response?.data?.message || "Could not save");
    } finally { setSaving(false); }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwErr(""); setPwMsg("");
    if (pw.newPassword !== pw.confirm) { setPwErr("New passwords don't match"); return; }
    setPwSaving(true);
    try {
      await api.post("/auth/change-password", { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPwMsg("Password changed ✓");
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      setTimeout(() => setPwMsg(""), 2500);
    } catch (e2) {
      setPwErr(e2.response?.data?.message || "Could not change password");
    } finally { setPwSaving(false); }
  }

  return (
    <div className="page profile-page">
      <div className="board-head">
        <div><h1>My Profile</h1><p className="muted">Manage your details and password</p></div>
      </div>

      <div className="profile-grid">
        {/* Details card */}
        <form className="card-panel" onSubmit={saveProfile}>
          <h3>Details</h3>
          <div className="profile-avatar-row">
            <Avatar user={{ ...user, avatarUrl: form.avatarUrl, avatarColor: form.avatarColor }} size="xl" />
            <div>
              <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>Upload photo</button>
              {form.avatarUrl && (
                <button type="button" className="btn-ghost" style={{ marginLeft: 8 }}
                  onClick={() => setForm((f) => ({ ...f, avatarUrl: "" }))}>Remove</button>
              )}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickImage} />
              <div className="color-row" style={{ marginTop: 12 }}>
                {COLORS.map((c) => (
                  <button type="button" key={c} className={`swatch ${form.avatarColor === c ? "on" : ""}`}
                    style={{ background: c }} onClick={() => setForm({ ...form, avatarColor: c })} />
                ))}
              </div>
            </div>
          </div>

          {err && <div className="alert">{err}</div>}
          <label>Full name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <label>Role</label>
          <RoleSelect value={form.designation} onChange={(v) => setForm({ ...form, designation: v })} canAdd={isAdmin} />
          <label>Phone</label>
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91…" />
          <label>Bio</label>
          <textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="A line about you" />
          <div className="profile-actions">
            {savedMsg && <span className="ok-msg">{savedMsg}</span>}
            <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
          </div>
        </form>

        {/* Account card */}
        <div className="card-panel">
          <h3>Account</h3>
          <div className="profile-field"><span className="muted">Email</span><b>{user.email}</b></div>
          <div className="profile-field"><span className="muted">Role</span><span className={`role-badge ${user.role}`}>{user.role}</span></div>
          <div className="profile-field"><span className="muted">Team</span><b>{user.team?.name || "Unassigned"}</b></div>

          <h3 style={{ marginTop: 24 }}>Change password</h3>
          <form onSubmit={changePassword}>
            {pwErr && <div className="alert">{pwErr}</div>}
            <label>Current password</label>
            <input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
            <label>New password</label>
            <input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
            <label>Confirm new password</label>
            <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
            <div className="profile-actions">
              {pwMsg && <span className="ok-msg">{pwMsg}</span>}
              <button className="btn-primary" disabled={pwSaving}>{pwSaving ? "Saving…" : "Update password"}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
