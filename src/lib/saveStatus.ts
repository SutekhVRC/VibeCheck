import { useSyncExternalStore } from "react";
import { errorText } from "./errors";

/*
 * Whether settings saved, for the status bar's saved icon: every save goes
 * through `trackSave`, which notes success (the icon draws a tick) or
 * failure (it turns red with the reason, until the next save works).
 * Apps built on VibeCheck can track their own saves the same way.
 */

export type SaveStatus = {
  /** "idle" until something saves */
  state: "idle" | "saved" | "failed";
  /** Counts saves, so each one can animate */
  count: number;
  /** Why the last save failed */
  error: string | null;
  /** When the last save finished (ms) */
  at: number | null;
};

let status: SaveStatus = { state: "idle", count: 0, error: null, at: null };
const listeners = new Set<() => void>();

function set(next: SaveStatus) {
  status = next;
  listeners.forEach((l) => l());
}

/** Notes how `save` went, and passes its result (or error) on */
export async function trackSave<T>(save: Promise<T>): Promise<T> {
  try {
    const result = await save;
    set({
      state: "saved",
      count: status.count + 1,
      error: null,
      at: Date.now(),
    });
    return result;
  } catch (e) {
    set({
      state: "failed",
      count: status.count + 1,
      error: errorText(e),
      at: Date.now(),
    });
    throw e;
  }
}

export function useSaveStatus() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}
