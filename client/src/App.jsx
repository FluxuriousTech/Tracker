import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Navbar from "./components/Navbar.jsx";
import BackgroundFX from "./components/BackgroundFX.jsx";
import Login from "./pages/Login.jsx";
import Board from "./pages/Board.jsx";
import Teams from "./pages/Teams.jsx";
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

export default function App() {
  const { user } = useAuth();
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
        <Route path="/profile" element={<Protected><Profile /></Protected>} />
        <Route path="/employee/:id" element={<Protected><EmployeeProfile /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
