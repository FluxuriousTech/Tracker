import { createContext, useContext, useState } from "react";
import api from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("flux_user");
    return raw ? JSON.parse(raw) : null;
  });

  async function login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("flux_token", data.token);
    localStorage.setItem("flux_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem("flux_token");
    localStorage.removeItem("flux_user");
    setUser(null);
  }

  function updateUser(u) {
    localStorage.setItem("flux_user", JSON.stringify(u));
    setUser(u);
  }

  const isAdmin = user?.role === "admin";
  // Sales access: admins, anyone with a "Sales" designation, or a team named "Sales"
  const isSales =
    isAdmin ||
    /sales/i.test(user?.designation || "") ||
    /sales/i.test(user?.team?.name || "");

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser, isAdmin, isSales }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
