import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { DataContext } from "./smartdayContext";
import type { CloudConflictChoice, StorageMode, StorageStatus } from "./smartdayContext";
import type { ThemePresetId } from "./themePresets";
import { defaultSettings, normalizeSettings } from "./smartdayUtils";
import { getCloudSession, loadCloudData, saveCloudData } from "./cloudApi";

const STORAGE_KEY = "smartday-v2-web";
const STORAGE_MODE_KEY = "smartday-storage-mode";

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
  theme: "dark" | "light" | "system" | "mixed";
  themePreset: ThemePresetId | "custom";
  themeStyle: "glass" | "mixed" | "simple";
  accentColor: string;
  dashboardBackground: string | null;
  notificationsEnabled: boolean;
  taskAlarmsEnabled: boolean;
  reminderAlarmsEnabled: boolean;
  dailyAlarmsEnabled: boolean;
  alarmSound: "classic" | "bell" | "digital";
  alarmSoundEnabled: boolean;
  alarmVibrationEnabled: boolean;
  timeFormat: "12h" | "24h";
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
  settings: defaultSettings,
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

function normalizeAppData(value: unknown): AppData {
  if (!isRecord(value)) throw new Error("Smart Day data has an invalid format.");
  return {
    ...defaultData,
    ...value,
    settings: normalizeSettings(value.settings),
    tasks: Array.isArray(value.tasks) ? value.tasks as Task[] : [],
    habits: Array.isArray(value.habits) ? value.habits as Habit[] : [],
    routines: Array.isArray(value.routines) ? value.routines as Routine[] : [],
    reminders: Array.isArray(value.reminders) ? value.reminders as Reminder[] : [],
    alarms: Array.isArray(value.alarms) ? value.alarms as Alarm[] : [],
    focusSessions: Array.isArray(value.focusSessions) ? value.focusSessions as FocusSession[] : [],
    categories: Array.isArray(value.categories) ? value.categories as Category[] : defaultData.categories,
    projects: Array.isArray(value.projects) ? value.projects as Project[] : [],
    handledAlerts: Array.isArray(value.handledAlerts) ? value.handledAlerts.filter((item): item is string => typeof item === "string") : [],
  } as AppData;
}

function readStorageMode(): StorageMode {
  try {
    return localStorage.getItem(STORAGE_MODE_KEY) === "database" ? "database" : "local";
  } catch (reason) {
    console.error("Could not read the Smart Day storage mode.", reason);
    return "local";
  }
}

function hasLocalContent(data: AppData): boolean {
  return (
    data.tasks.length > 0 ||
    data.habits.length > 0 ||
    data.routines.length > 0 ||
    data.reminders.length > 0 ||
    data.alarms.length > 0 ||
    data.focusSessions.length > 0 ||
    data.projects.length > 0 ||
    data.handledAlerts.length > 0 ||
    data.settings.userProfile !== null ||
    JSON.stringify(data.categories) !== JSON.stringify(defaultData.categories) ||
    JSON.stringify(data.settings) !== JSON.stringify(defaultSettings)
  );
}

function readStoredData(): { data: AppData; error: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: defaultData, error: "" };
    const value: unknown = JSON.parse(raw);
    return { data: normalizeAppData(value), error: "" };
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
  const [storageMode, setStorageModeState] = useState(readStorageMode);
  const [data, setDataState] = useState(initial.data);
  const [storageError, setStorageError] = useState(initial.error);
  const [storageReady, setStorageReady] = useState(storageMode === "local");
  const [storageStatus, setStorageStatus] = useState<StorageStatus>(storageMode === "local" ? "ready" : "loading");
  const dataRef = useRef(initial.data);
  const cloudWriteQueue = useRef<Promise<void>>(Promise.resolve());
  const cloudWriteRevision = useRef(0);

  const setData: Dispatch<SetStateAction<AppData>> = useCallback((action) => {
    const next = typeof action === "function" ? action(dataRef.current) : action;
    dataRef.current = next;
    setDataState(next);

    if (storageMode === "local") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setStorageError("");
      } catch (reason) {
        console.error("Could not save Smart Day browser storage.", reason);
        setStorageError("Changes could not be saved to this browser. Check available storage and privacy settings.");
      }
      return;
    }

    const session = getCloudSession();
    if (!session) {
      setStorageStatus("error");
      setStorageError("Sign in to your database account to save changes.");
      return;
    }

    const revision = ++cloudWriteRevision.current;
    setStorageStatus("syncing");
    const write = cloudWriteQueue.current
      .catch(() => undefined)
      .then(() => saveCloudData(session.token, next))
      .then(() => {
        if (revision === cloudWriteRevision.current) {
          setStorageStatus("synced");
          setStorageError("");
        }
      });
    cloudWriteQueue.current = write;
    void write.catch((reason: unknown) => {
      console.error("Could not save Smart Day data to the database.", reason);
      if (revision === cloudWriteRevision.current) {
        setStorageStatus("error");
        setStorageError(reason instanceof Error ? reason.message : "Changes could not be saved to the database.");
      }
    });
  }, [storageMode]);

  const saveData = useCallback(async () => {
    const current = dataRef.current;
    if (storageMode === "local") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
        setStorageError("");
      } catch (reason) {
        console.error("Could not save Smart Day browser storage.", reason);
        setStorageError("Changes could not be saved to this browser. Check available storage and privacy settings.");
        throw reason;
      }
      return;
    }

    const session = getCloudSession();
    if (!session) {
      const error = new Error("Sign in to your database account to save changes.");
      setStorageStatus("error");
      setStorageError(error.message);
      throw error;
    }

    const revision = ++cloudWriteRevision.current;
    setStorageStatus("syncing");
    const write = cloudWriteQueue.current
      .catch(() => undefined)
      .then(() => saveCloudData(session.token, current))
      .then(() => {
        if (revision === cloudWriteRevision.current) {
          setStorageStatus("synced");
          setStorageError("");
        }
      })
      .catch((reason: unknown) => {
        console.error("Could not save Smart Day data to the database.", reason);
        if (revision === cloudWriteRevision.current) {
          setStorageStatus("error");
          setStorageError(reason instanceof Error ? reason.message : "Changes could not be saved to the database.");
        }
        throw reason;
      });
    cloudWriteQueue.current = write;
    await write;
  }, [storageMode]);

  const switchStorageMode = useCallback(async (
    mode: StorageMode,
    choice?: CloudConflictChoice,
  ): Promise<"changed" | "conflict"> => {
    if (mode === "local") {
      if (storageMode === "database") {
        let localData = readStoredData().data;
        const session = getCloudSession();
        if (session && choice !== "use-local") {
          const remoteData = await loadCloudData(session.token);
          if (remoteData !== null) localData = normalizeAppData(remoteData);
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(localData));
        dataRef.current = localData;
        setDataState(localData);
      }
      localStorage.setItem(STORAGE_MODE_KEY, "local");
      setStorageModeState("local");
      setStorageReady(true);
      setStorageStatus("ready");
      setStorageError("");
      return "changed";
    }

    const session = getCloudSession();
    if (!session) throw new Error("Sign in to a database account before choosing database storage.");

    setStorageStatus("loading");
    const localData = normalizeAppData(dataRef.current);
    const remoteData = await loadCloudData(session.token);
    const cloudData = remoteData === null ? null : normalizeAppData(remoteData);

    if (cloudData && hasLocalContent(localData) && !choice && JSON.stringify(localData) !== JSON.stringify(cloudData)) {
      setStorageStatus(storageMode === "database" ? "synced" : "ready");
      return "conflict";
    }

    let activeData: AppData;
    if (cloudData && choice === "use-cloud") {
      activeData = cloudData;
    } else if (cloudData && !hasLocalContent(localData)) {
      activeData = cloudData;
    } else {
      activeData = localData;
      await saveCloudData(session.token, activeData);
    }

    localStorage.setItem(STORAGE_MODE_KEY, "database");
    dataRef.current = activeData;
    setDataState(activeData);
    setStorageModeState("database");
    setStorageReady(true);
    setStorageStatus("synced");
    setStorageError("");
    return "changed";
  }, [storageMode]);

  useEffect(() => {
    if (storageMode === "local") return;

    const session = getCloudSession();
    if (!session) return;

    let active = true;
    void (async () => {
      try {
        const remoteData = await loadCloudData(session.token);
        let next = remoteData === null ? normalizeAppData(dataRef.current) : normalizeAppData(remoteData);
        if (remoteData === null) await saveCloudData(session.token, next);
        if (!active) return;
        dataRef.current = next;
        setDataState(next);
        setStorageError("");
        setStorageStatus("synced");
        setStorageReady(true);
      } catch (reason) {
        if (!active) return;
        console.error("Could not load Smart Day data from the database.", reason);
        setStorageStatus("error");
        setStorageError(reason instanceof Error ? reason.message : "Smart Day could not load database data.");
      }
    })();

    return () => {
      active = false;
    };
  }, [storageMode]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_MODE_KEY) {
        const nextMode = event.newValue === "database" ? "database" : "local";
        setStorageModeState(nextMode);
        setStorageReady(nextMode === "local");
        setStorageStatus(nextMode === "local" ? "ready" : "loading");
        if (nextMode === "database" && !getCloudSession()) {
          setStorageStatus("error");
          setStorageError("Database storage is selected, but no database account is signed in.");
        }
        return;
      }
      if (event.key !== STORAGE_KEY) return;
      if (storageMode !== "local") return;
      if (event.newValue === null) {
        dataRef.current = defaultData;
        setDataState(defaultData);
        setStorageError("");
        return;
      }
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        const next = normalizeAppData(parsed);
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
  }, [storageMode]);

  return (
    <DataContext.Provider value={{
      data,
      setData,
      saveData,
      storageError,
      storageMode,
      storageStatus,
      storageReady,
      switchStorageMode,
      clearStorageError: () => setStorageError(""),
    }}>
      {children}
    </DataContext.Provider>
  );
}

