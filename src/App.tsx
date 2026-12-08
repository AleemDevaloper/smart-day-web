import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AppDataProvider } from "./lib/smartday";
import { getLocalAccount, hasLocalSession } from "./lib/account";
import SmartDayShell from "./components/SmartDayShell";
import Account from "./pages/Account";
import AccountStart from "./pages/AccountStart";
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
    const timer = window.setTimeout(() => setReady(true), 420);
    return () => window.clearTimeout(timer);
  }, []);

  if (!ready) {
    return (
      <main className="loading-screen" role="status" aria-live="polite">
        <span className="loading-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg></span>
        <strong>Smart Day</strong>
        <span className="loading-caption">Getting your day ready…</span>
        <span className="loading-track"><span /></span>
      </main>
    );
  }

  return (
    <AppDataProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/welcome" element={<AccountStart />} />
          <Route path="/login" element={<Account mode="login" />} />
          <Route path="/signup" element={<Account mode="signup" />} />
          <Route element={<RequireLocalSession />}>
            <Route element={<SmartDayShell />}>
              <Route index element={<HomePage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="focus" element={<FocusPage />} />
              <Route path="habits" element={<HabitsPage />} />
              <Route path="routines" element={<RoutinesPage />} />
              <Route path="reminders" element={<RemindersPage />} />
              <Route path="alarms" element={<AlarmsPage />} />
              <Route path="categories" element={<CategoriesPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppDataProvider>
  );
}

function RequireLocalSession() {
  const account = getLocalAccount();
  if (!hasLocalSession()) return <Navigate to={account ? "/login" : "/welcome"} replace />;
  return <Outlet />;
}
