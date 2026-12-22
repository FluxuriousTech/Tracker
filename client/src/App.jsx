import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import api from "./api";
import Navbar from "./components/Navbar.jsx";
import BackgroundFX from "./components/BackgroundFX.jsx";
import Login from "./pages/Login.jsx";
import Board from "./pages/Board.jsx";
import Teams from "./pages/Teams.jsx";
import Leads from "./pages/Leads.jsx";
import Prospecting from "./pages/Prospecting.jsx";
import Calendar from "./pages/Calendar.jsx";
import Leaves from "./pages/Leaves.jsx";
import Deadline from "./pages/Deadline.jsx";
import Profile from "./pages/Profile.jsx";
import EmployeeProfile from "./pages/EmployeeProfile.jsx";

function Protected({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === "admin" ? children : <Navigate to="/" replace />;
}

function SalesRoute({ children }) {
  const { user, isSales } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return isSales ? children : <Navigate to="/" replace />;
}

export default function App() {
  const { user } = useAuth();

  // Presence heartbeat: while logged in, tell the server we're active.
  // Fires on login, every 45s, and when the tab regains focus.
  useEffect(() => {
    if (!user) return;
    let alive = true;
    const ping = () => {
      if (document.visibilityState === "hidden") return;
      api.post("/users/heartbeat").catch(() => {});
    };
    ping();
    const id = setInterval(() => { if (alive) ping(); }, 45000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [user]);

  return (
    <>
      <BackgroundFX />
      {user && <Navbar />}
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/" element={<Protected><Board /></Protected>} />
        <Route path="/calendar" element={<Protected><Calendar /></Protected>} />
        <Route path="/deadlines" element={<Protected><Deadline /></Protected>} />
        <Route path="/leaves" element={<Protected><Leaves /></Protected>} />
        <Route path="/teams" element={<AdminRoute><Teams /></AdminRoute>} />
        <Route path="/leads" element={<SalesRoute><Leads /></SalesRoute>} />
        <Route path="/prospecting" element={<SalesRoute><Prospecting /></SalesRoute>} />
        <Route path="/profile" element={<Protected><Profile /></Protected>} />
        <Route path="/employee/:id" element={<Protected><EmployeeProfile /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
