import type { WindowFrame } from "@bindings/WindowFrame";
import { getCurrentWindow, type Window } from "@tauri-apps/api/window";
import { useSyncExternalStore } from "react";

export type { WindowFrame };

/*
 * The window's frame: Hedon's own (the default: no system title bar or
 * border, a slim strip with the window keys, see WindowBar), or the
 * system's (the window manager's title bar and border).
 *
 * Saved in Config.json (window_frame). The window is made with it when
 * Hedon starts (src-tauri/src/lib.rs, open_main_window), which tells the
 * page by setting window.__HEDON_FRAME__. On Linux that frame stays until
 * Hedon restarts: on Wayland a window's frame can't be swapped once it's
 * made. Elsewhere a new choice shows straight away.
 */

/** A new frame shows only after a restart */
export const frameNeedsRestart = /Linux/.test(navigator.userAgent);

let shown: WindowFrame | null = null;
const listeners = new Set<() => void>();

/** The app's window, or null outside the app (the browser preview) */
export function appWindow(): Window | null {
  try {
    return getCurrentWindow();
  } catch {
    return null;
  }
}

/** The frame the window has now */
export function windowFrame(): WindowFrame {
  shown ??=
    (globalThis as { __HEDON_FRAME__?: unknown }).__HEDON_FRAME__ === "system"
      ? "system"
      : "hedon";
  return shown;
}

/** Shows the saved frame, where it can be swapped without a restart */
export function followSavedFrame(saved: WindowFrame) {
  if (frameNeedsRestart || saved === windowFrame()) return;
  shown = saved;
  appWindow()
    ?.setDecorations(saved === "system")
    .catch(() => {});
  listeners.forEach((l) => l());
}

export function useWindowFrame(): WindowFrame {
  return useSyncExternalStore((changed) => {
    listeners.add(changed);
    return () => listeners.delete(changed);
  }, windowFrame);
}
