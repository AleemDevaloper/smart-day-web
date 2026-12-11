import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AppDataProvider } from "./lib/smartday";
import { getCloudSession, clearCloudSession } from "./lib/cloudApi";
import { useSmartDay } from "./lib/useSmartDay";
import SmartDayShell from "./components/SmartDayShell";
import ReleaseUpdateNotice from "./components/ReleaseUpdateNotice";
import AssistantPage from "./pages/AssistantPage";
import ChatPage from "./pages/ChatPage";
import Account from "./pages/Account";
import AccountStart from "./pages/AccountStart";
import AuthCallback from "./pages/AuthCallback";
import {
  AlarmsPage,
  CalendarPage,
  CategoriesPage,
  FocusPage,
  HabitsPage,
  HomePage,
  RemindersPage,
  RoutinesPage,
  SettingsPage,
  StatsPage,
  TasksPage,
} from "./pages/SmartDayPages";

export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    localStorage.removeItem("smartday-local-account");
    localStorage.removeItem("smartday-local-session");
    const timer = window.setTimeout(() => setReady(true), 420);
    return () => window.clearTimeout(timer);
  }, []);

  if (!ready) {
    return <LoadingScreen caption="Getting your day ready…" />;
  }

  return (
    <AppDataProvider>
      <BrowserRouter>
        <ReleaseUpdateNotice />
        <Routes>
          <Route path="/welcome" element={<AccountStart />} />
          <Route path="/login" element={<Account mode="login" />} />
          <Route path="/signup" element={<Account mode="signup" />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route element={<RequireAppSession />}>
            <Route element={<RequireStorageReady />}>
              <Route element={<SmartDayShell />}>
                <Route index element={<HomePage />} />
                <Route path="tasks" element={<TasksPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="stats" element={<StatsPage />} />
                <Route path="focus" element={<FocusPage />} />
                <Route path="messages" element={<ChatPage />} />
                <Route path="assistant" element={<AssistantPage />} />
                <Route path="habits" element={<HabitsPage />} />
                <Route path="routines" element={<RoutinesPage />} />
                <Route path="reminders" element={<RemindersPage />} />
                <Route path="alarms" element={<AlarmsPage />} />
                <Route path="categories" element={<CategoriesPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppDataProvider>
  );
}

function RequireAppSession() {
  if (!getCloudSession()) return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

function RequireStorageReady() {
  const { storageReady, storageStatus, storageError, storageMode, switchStorageMode } = useSmartDay();
  const [message, setMessage] = useState("");

  if (storageReady) return <Outlet />;
  const needsLogin = storageMode === "database" && !getCloudSession();
  if (!needsLogin && (storageStatus === "loading" || storageStatus === "syncing")) {
    return <LoadingScreen caption="Loading your saved day…" />;
  }

  return (
    <main className="auth-page">
      <section className="auth-card" role="alert">
        <div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg></span><span><strong>Smart Day</strong><small>Storage needs attention</small></span></div>
        <h1>Could not load your saved day.</h1>
        <p className="muted">{storageError || "Database storage is unavailable."}</p>
        {message && <p className="auth-error" role="status">{message}</p>}
        <div className="auth-actions">
          <button type="button" className="button button-primary" onClick={() => {
            void switchStorageMode("local", "use-local").catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "Could not switch to local storage."));
          }}>Use this browser's saved copy</button>
          <button type="button" className="button button-secondary" onClick={() => {
            clearCloudSession();
            window.location.assign("/login");
          }}>Sign in to database account</button>
        </div>
        <p className="auth-privacy">Switching uses the existing local browser copy and keeps your Supabase account signed in.</p>
      </section>
    </main>
  );
}

function LoadingScreen({ caption }: { caption: string }) {
  return (
    <main className="loading-screen" role="status" aria-live="polite">
      <span className="loading-mark" aria-hidden="true">
        <img src="/smart-day-icon.svg" alt="" />
      </span>
      <div className="loading-brand">
        <strong>Smart <span>Day</span></strong>
        <small>PLAN <i /> FOCUS <i /> ACHIEVE</small>
      </div>
      <span className="loading-caption">{caption}</span>
      <span className="loading-track"><span /></span>
    </main>
  );
}
