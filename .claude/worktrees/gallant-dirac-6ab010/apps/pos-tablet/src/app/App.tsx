import { useEffect, useState } from "react";
import { ToastProvider } from "@pos/ui-kit";

import LoginPage             from "../features/auth/LoginPage";
import PosScreen             from "../features/pos/PosScreen";
import AdminLayout           from "../layout/AdminLayout";
import LogoutSummaryScreen   from "../features/reports/LogoutSummaryScreen";
import OrientationGuard      from "../components/OrientationGuard";

/* ── Types ──────────────────────────────────────────────── */

export type AuthUser = {
  id:           number;
  name:         string;
  email:        string;
  role?:        string;
  role_name?:   string;
  role_id?:     number;
  permissions?: string[];
};

type AppMode = "pos" | "admin" | "logout-summary";

/* ── Helpers ─────────────────────────────────────────────── */

const getStoredUser = (): AuthUser | null => {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
};

const normaliseRole = (user: AuthUser | null) =>
  String(user?.role ?? user?.role_name ?? "").toLowerCase();

/* ── App ─────────────────────────────────────────────────── */

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(getStoredUser);
  const [authenticated, setAuthenticated] = useState(
    () => Boolean(localStorage.getItem("token") && getStoredUser())
  );
  const [mode, setMode] = useState<AppMode>("pos");

  const role          = normaliseRole(currentUser);
  const canAccessAdmin = role === "admin" || role === "supervisor";

  /* Guard: if admin is removed, kick back to pos */
  useEffect(() => {
    if (mode === "admin" && !canAccessAdmin) setMode("pos");
  }, [mode, canAccessAdmin]);

  /* ── Handlers ─────────────────────────────────────────── */

  const handleLogin = (user: AuthUser) => {
    setCurrentUser(user);
    setAuthenticated(true);
    setMode("pos");
  };

  const handleLogout = () => setMode("logout-summary");

  const handleLogoutComplete = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setCurrentUser(null);
    setAuthenticated(false);
    setMode("pos");
  };

  /* ── Render ───────────────────────────────────────────── */

  if (!authenticated) {
    return (
      <OrientationGuard>
        <ToastProvider>
          <LoginPage onLogin={handleLogin} />
        </ToastProvider>
      </OrientationGuard>
    );
  }

  return (
    <OrientationGuard>
    <ToastProvider>
      {mode === "pos" && (
        <PosScreen
          role={role}
          onGoToAdmin={() => { if (canAccessAdmin) setMode("admin"); }}
          onLogout={handleLogout}
        />
      )}

      {mode === "admin" && (
        <AdminLayout
          role={role}
          onBackToPos={() => setMode("pos")}
          onLogout={handleLogout}
        />
      )}

      {mode === "logout-summary" && (
        <LogoutSummaryScreen
          role={role}
          onContinueToLogin={handleLogoutComplete}
        />
      )}
    </ToastProvider>
    </OrientationGuard>
  );
}
