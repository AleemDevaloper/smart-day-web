import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { DataContext } from "./smartdayContext";

const STORAGE_KEY = "smartday-v2-web";

export type Priority = "none" | "low" | "medium" | "high" | "critical";
export type AppPage = "home" | "tasks" | "calendar" | "stats" | "focus" | "habits" | "routines" | "reminders" | "alarms" | "categories" | "settings";

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  categoryId: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  isCompleted: boolean;
  completedAt: string | null;
  reminderEnabled: boolean;
  projectId: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  name: string;
  color: string;
  unit: string;
  targetPerDay: number;
  currentStreak: number;
  bestStreak: number;
  logs: Record<string, number>;
}

export interface Routine {
  id: string;
  name: string;
  color: string;
  steps: string[];
  completedDates: string[];
}

export interface Reminder {
  id: string;
  title: string;
  notes: string;
  scheduledDate: string;
  time: string;
  isCompleted: boolean;
}

export interface Alarm {
  id: string;
  label: string;
  time: string;
  enabled: boolean;
}

export interface FocusSession {
  id: string;
  startedAt: string;
  durationMinutes: number;
  focusedMinutes: number;
  completed: boolean;
  taskId?: string;
  taskTitle?: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  targetDate: string;
}

export interface AppSettings {
  theme: "dark" | "light" | "system";
  themeStyle: "glass" | "mixed" | "simple";
  accentColor: string;
  notificationsEnabled: boolean;
  dayStart: string;
  dayEnd: string;
  focusDurationMinutes: number;
  focusBreakMinutes: number;
  compactMode: boolean;
  largeText: boolean;
  userProfile: { name: string; email: string; bio: string } | null;
}

export interface AppData {
  settings: AppSettings;
  tasks: Task[];
  habits: Habit[];
  routines: Routine[];
  reminders: Reminder[];
  alarms: Alarm[];
  focusSessions: FocusSession[];
  categories: Category[];
  projects: Project[];
  handledAlerts: string[];
}

const defaultData: AppData = {
  settings: {
    theme: "dark",
    themeStyle: "glass",
    accentColor: "#0AF272",
    notificationsEnabled: false,
    dayStart: "05:00",
    dayEnd: "23:59",
    focusDurationMinutes: 25,
    focusBreakMinutes: 5,
    compactMode: false,
    largeText: false,
    userProfile: null,
  },
  tasks: [],
  habits: [],
  routines: [],
  reminders: [],
  alarms: [],
  focusSessions: [],
  categories: [
    { id: "work", name: "Work", color: "#4D9FFF" },
    { id: "personal", name: "Personal", color: "#9B7BFF" },
    { id: "health", name: "Health", color: "#2DD4BF" },
  ],
  projects: [],
  handledAlerts: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStoredData(): { data: AppData; error: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: defaultData, error: "" };
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) throw new Error("Saved data has an invalid format.");
    const settings = isRecord(value.settings) ? value.settings : {};
    return {
      data: {
        ...defaultData,
        ...value,
        settings: { ...defaultData.settings, ...settings },
        tasks: Array.isArray(value.tasks) ? value.tasks as Task[] : [],
        habits: Array.isArray(value.habits) ? value.habits as Habit[] : [],
        routines: Array.isArray(value.routines) ? value.routines as Routine[] : [],
        reminders: Array.isArray(value.reminders) ? value.reminders as Reminder[] : [],
        alarms: Array.isArray(value.alarms) ? value.alarms as Alarm[] : [],
        focusSessions: Array.isArray(value.focusSessions) ? value.focusSessions as FocusSession[] : [],
        categories: Array.isArray(value.categories) ? value.categories as Category[] : defaultData.categories,
        projects: Array.isArray(value.projects) ? value.projects as Project[] : [],
        handledAlerts: Array.isArray(value.handledAlerts) ? value.handledAlerts.filter((item): item is string => typeof item === "string") : [],
      } as AppData,
      error: "",
    };
  } catch (reason) {
    console.error("Could not read Smart Day browser storage.", reason);
    return {
      data: defaultData,
      error: "Saved data could not be read. Export or clear browser storage before saving new changes.",
    };
  }
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(readStoredData);
  const [data, setDataState] = useState(initial.data);
  const [storageError, setStorageError] = useState(initial.error);
  const dataRef = useRef(initial.data);
  const setData: Dispatch<SetStateAction<AppData>> = useCallback((action) => {
    const next = typeof action === "function" ? action(dataRef.current) : action;
    dataRef.current = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageError("");
    } catch (reason) {
      console.error("Could not save Smart Day browser storage.", reason);
      setStorageError("Changes could not be saved to this browser. Check available storage and privacy settings.");
    }
    setDataState(next);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || event.newValue === null) return;
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        if (!isRecord(parsed)) throw new Error("Saved data has an invalid format.");
        const settings = isRecord(parsed.settings) ? parsed.settings : {};
        const next: AppData = {
          ...defaultData,
          ...parsed,
          settings: { ...defaultData.settings, ...settings },
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks as Task[] : [],
          habits: Array.isArray(parsed.habits) ? parsed.habits as Habit[] : [],
          routines: Array.isArray(parsed.routines) ? parsed.routines as Routine[] : [],
          reminders: Array.isArray(parsed.reminders) ? parsed.reminders as Reminder[] : [],
          alarms: Array.isArray(parsed.alarms) ? parsed.alarms as Alarm[] : [],
          focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions as FocusSession[] : [],
          categories: Array.isArray(parsed.categories) ? parsed.categories as Category[] : defaultData.categories,
          projects: Array.isArray(parsed.projects) ? parsed.projects as Project[] : [],
          handledAlerts: Array.isArray(parsed.handledAlerts) ? parsed.handledAlerts.filter((item): item is string => typeof item === "string") : [],
        } as AppData;
        dataRef.current = next;
        setDataState(next);
        setStorageError("");
      } catch (reason) {
        console.error("Could not sync Smart Day browser storage.", reason);
        setStorageError("Data changed in another tab but could not be read.");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <DataContext.Provider value={{ data, setData, storageError, clearStorageError: () => setStorageError("") }}>
      {children}
    </DataContext.Provider>
  );
}

