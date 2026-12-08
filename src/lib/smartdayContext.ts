import { createContext, type Dispatch, type SetStateAction } from "react";
import type { AppData } from "./smartday";

export interface DataContextValue {
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  storageError: string;
  clearStorageError: () => void;
}

export const DataContext = createContext<DataContextValue | null>(null);
