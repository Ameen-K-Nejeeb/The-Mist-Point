import { useState } from "react";
import { Eye, EyeOff, Lock, LogIn, User } from "lucide-react";
import api from "../api";

export default function LoginPage({ onLoginSuccess, initialError = "" }) {
  const [credentials, setCredentials] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState(initialError);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");

    const username = credentials.username.trim();
    const password = credentials.password;

    if (!username || !password) {
      setAuthError("Username and password or PIN are required.");
      return;
    }

    setLoading(true);
    try {
      const tokenRes = await api.post("/token/", { username, password });
      localStorage.setItem("pjb_access_token", tokenRes.data.access);
      if (tokenRes.data.refresh) {
        localStorage.setItem("pjb_refresh_token", tokenRes.data.refresh);
      }
      setCredentials({ username: "", password: "" });
      await onLoginSuccess();
    } catch (err) {
      localStorage.removeItem("pjb_access_token");
      localStorage.removeItem("pjb_refresh_token");
      setAuthError(
        err?.response?.data?.detail || "Invalid credentials or backend server unreachable."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1F19] text-[#F7F3EB] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-[#111615] border border-[#D4AF37]/40 rounded-3xl p-8 shadow-2xl space-y-5"
      >
        <div className="space-y-1">
          <div className="text-xs uppercase tracking-widest text-[#D4AF37] font-bold">
            Parunthumpara • Idukki, Kerala
          </div>
          <h1 className="text-2xl font-extrabold">Parunthumpara Juice &amp; Bake</h1>
          <p className="text-xs text-[#9FB3AC]">
            Sign in with your assigned Admin or Counter Staff credentials.
          </p>
        </div>

        {authError && (
          <div className="p-3 rounded-xl bg-red-950/70 border border-red-500/40 text-xs text-red-200">
            {authError}
          </div>
        )}

        <div>
          <label className="block text-xs text-[#9FB3AC] mb-1.5">Username</label>
          <div className="relative">
            <User className="w-4 h-4 text-[#9FB3AC] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              autoComplete="username"
              placeholder="Enter username"
              value={credentials.username}
              onChange={(e) => setCredentials({ ...credentials, username: e.target.value })}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#9FB3AC] mb-1.5">Password / Counter PIN</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-[#9FB3AC] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Enter password or PIN"
              value={credentials.password}
              onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
              className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9FB3AC] hover:text-[#D4AF37] cursor-pointer"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-sm hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>{loading ? "Signing In..." : "Sign In"}</span>
        </button>
      </form>
    </div>
  );
}