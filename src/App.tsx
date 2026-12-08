import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppDataProvider } from "./lib/smartday";
import SmartDayShell from "./components/SmartDayShell";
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
  return (
    <AppDataProvider>
      <BrowserRouter>
        <Routes>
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppDataProvider>
  );
}
