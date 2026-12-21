import axios from "axios";

const api = axios.create({
  // In dev, .env points this at http://localhost:5000/api.
  // In production (single-service deploy) it falls back to same-origin "/api".
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

// Attach the saved token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("flux_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the token is rejected, bounce to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("flux_token");
      localStorage.removeItem("flux_user");
      if (!window.location.pathname.includes("/login")) window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

export default api;
