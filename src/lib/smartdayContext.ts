import { createContext, type Dispatch, type SetStateAction } from "react";
import type { AppData } from "./smartday";

export type StorageMode = "local" | "database";
export type StorageStatus = "ready" | "loading" | "syncing" | "synced" | "error";
export type CloudConflictChoice = "use-cloud" | "replace-cloud" | "use-local";

export interface DataContextValue {
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  saveData: () => Promise<void>;
  storageError: string;
  storageMode: StorageMode;
  storageStatus: StorageStatus;
  storageReady: boolean;
  switchStorageMode: (mode: StorageMode, choice?: CloudConflictChoice) => Promise<"changed" | "conflict">;
  clearStorageError: () => void;
}

export const DataContext = createContext<DataContextValue | null>(null);
