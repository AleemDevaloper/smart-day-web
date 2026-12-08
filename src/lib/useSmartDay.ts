import { useContext } from "react";
import { DataContext } from "./smartdayContext";

export function useSmartDay() {
  const context = useContext(DataContext);
  if (!context) throw new Error("useSmartDay must be used inside AppDataProvider.");
  return context;
}
