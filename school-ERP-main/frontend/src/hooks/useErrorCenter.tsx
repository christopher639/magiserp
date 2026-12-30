import { useEffect, useState } from "react";

export type ErrorEntry = {
  id: string;
  message: string;
  source?: string;
  stack?: string;
  createdAt: string;
};

const STORAGE_KEY = "admin:error-center";
const MAX_ERRORS = 50;

const readErrors = (): ErrorEntry[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ErrorEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeErrors = (errors: ErrorEntry[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(errors.slice(0, MAX_ERRORS)));
  window.dispatchEvent(new CustomEvent("error-center:update"));
};

export const addErrorEntry = (entry: Omit<ErrorEntry, "id" | "createdAt">) => {
  const errors = readErrors();
  const newEntry: ErrorEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    ...entry,
  };
  writeErrors([newEntry, ...errors]);
};

export const clearErrorEntries = () => {
  writeErrors([]);
};

export function useErrorCenter() {
  const [errors, setErrors] = useState<ErrorEntry[]>(() => readErrors());

  useEffect(() => {
    const onUpdate = () => setErrors(readErrors());
    window.addEventListener("error-center:update", onUpdate as EventListener);
    return () => window.removeEventListener("error-center:update", onUpdate as EventListener);
  }, []);

  return {
    errors,
    clearErrors: clearErrorEntries,
  };
}
