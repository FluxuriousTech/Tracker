import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../api";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState("login"); // login | forgot
  const [fEmail, setFEmail] = useState("");
  const [fMsg, setFMsg] = useState("");
  const [fLoading, setFLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.message || "Login failed");
    } finally { setLoading(false); }
  }

  async function handleForgot(e) {
    e.preventDefault();
    setFMsg(""); setFLoading(true);
    try {
      const { data } = await api.post("/auth/forgot", { email: fEmail });
      setFMsg(data.message || "Request sent to the admin.");
    } catch {
      setFMsg("Something went wrong. Try again.");
    } finally { setFLoading(false); }
  }

  return (
    <div className="login-wrap">
      {mode === "login" ? (
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-brand">
            <span className="brand-mark big">F</span>
            <h1>Fluxurious Tracker</h1>
            <p>Sign in to manage your team's work</p>
          </div>
          {error && <div className="alert">{error}</div>}
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@fluxurioustech.com" required />
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
          <button className="btn-primary" disabled={loading}>{loading ? "Signing in…" : "Sign In"}</button>
          <button type="button" className="link-btn" onClick={() => { setMode("forgot"); setError(""); }}>
            Forgot password?
          </button>
        </form>
      ) : (
        <form className="login-card" onSubmit={handleForgot}>
          <div className="login-brand">
            <span className="brand-mark big">F</span>
            <h1>Reset password</h1>
            <p>We'll send a reset request to your admin</p>
          </div>
          {fMsg && <div className="ok-banner">{fMsg}</div>}
          <label>Your email</label>
          <input type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} placeholder="you@fluxurioustech.com" required />
          <button className="btn-primary" disabled={fLoading}>{fLoading ? "Sending…" : "Send reset request"}</button>
          <button type="button" className="link-btn" onClick={() => { setMode("login"); setFMsg(""); }}>
            ← Back to sign in
          </button>
        </form>
      )}
    </div>
  );
}
