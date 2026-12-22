import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useTutorial } from "../context/TutorialContext.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import NotificationBell from "./NotificationBell.jsx";
import Avatar from "./Avatar.jsx";
import Icon from "./Icon.jsx";

export default function Navbar() {
  const { user, logout, isAdmin, isSales } = useAuth();
  const { start } = useTutorial();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <nav className="nav">
      <div className="nav-brand" data-tour="brand">
        <span className="brand-mark">F</span>
        <span>Fluxurious <b>Tracker</b></span>
      </div>
      <div className="nav-links">
        <Link data-tour="nav-board" className={pathname === "/" ? "active" : ""} to="/"><Icon name="board" size={16} />Board</Link>
        <Link data-tour="nav-calendar" className={pathname === "/calendar" ? "active" : ""} to="/calendar"><Icon name="calendar" size={16} />Calendar</Link>
        <Link data-tour="nav-deadlines" className={pathname === "/deadlines" ? "active" : ""} to="/deadlines"><Icon name="clock" size={16} />Deadlines</Link>
        <Link data-tour="nav-leaves" className={pathname === "/leaves" ? "active" : ""} to="/leaves"><Icon name="leaf" size={16} />Leaves</Link>
        {isSales && (
          <Link data-tour="nav-leads" className={pathname === "/leads" ? "active" : ""} to="/leads">
            <Icon name="flag" size={16} />Leads
          </Link>
        )}
        {isSales && (
          <Link className={pathname === "/prospecting" ? "active" : ""} to="/prospecting">
            <Icon name="send" size={16} />Prospecting
          </Link>
        )}
        {isAdmin && (
          <Link data-tour="nav-teams" className={pathname === "/teams" ? "active" : ""} to="/teams">
            <Icon name="team" size={16} />Teams
          </Link>
        )}
      </div>
      <div className="nav-user">
        <ThemeToggle />
        <NotificationBell />
        <button className="btn-tour with-icon" data-tour="nav-tutorial" onClick={start} title="Replay the tutorial">
          <Icon name="sparkle" size={15} /> Tutorial
        </button>
        <button className="nav-profile" onClick={() => navigate("/profile")} title="Your profile">
          <Avatar user={user} />
          <div className="nav-user-meta">
            <strong>{user.name}</strong>
            <small>{user.designation}</small>
          </div>
        </button>
        <button className="btn-ghost with-icon" onClick={logout}><Icon name="logout" size={16} /> Logout</button>
      </div>
    </nav>
  );
}
