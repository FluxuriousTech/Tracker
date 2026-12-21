import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useTutorial } from "../context/TutorialContext.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import NotificationBell from "./NotificationBell.jsx";
import Avatar from "./Avatar.jsx";

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth();
  const { start } = useTutorial();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <nav className="nav">
      <div className="nav-brand" data-tour="brand">
        <span className="brand-mark">F</span>
        <span>Fluxurious <b>Portal</b></span>
      </div>
      <div className="nav-links">
        <Link data-tour="nav-board" className={pathname === "/" ? "active" : ""} to="/">Board</Link>
        <Link data-tour="nav-calendar" className={pathname === "/calendar" ? "active" : ""} to="/calendar">Calendar</Link>
        <Link data-tour="nav-deadlines" className={pathname === "/deadlines" ? "active" : ""} to="/deadlines">Deadlines</Link>
        <Link data-tour="nav-leaves" className={pathname === "/leaves" ? "active" : ""} to="/leaves">Leaves</Link>
        {isAdmin && (
          <Link data-tour="nav-teams" className={pathname === "/teams" ? "active" : ""} to="/teams">
            Teams
          </Link>
        )}
      </div>
      <div className="nav-user">
        <ThemeToggle />
        <NotificationBell />
        <button className="btn-tour" data-tour="nav-tutorial" onClick={start} title="Replay the tutorial">
          <span>?</span> Tutorial
        </button>
        <button className="nav-profile" onClick={() => navigate("/profile")} title="Your profile">
          <Avatar user={user} />
          <div className="nav-user-meta">
            <strong>{user.name}</strong>
            <small>{user.designation}</small>
          </div>
        </button>
        <button className="btn-ghost" onClick={logout}>Logout</button>
      </div>
    </nav>
  );
}
