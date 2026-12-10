import { mix } from "./color";
import type { LogoStop } from "./types";

/**
 * Builds a gradient map for the sidebar wordmark from three colours.
 *
 * The wordmark (components/Wordmark.tsx) takes one colour per part from the
 * map, at these brightness bands (LOGO_BANDS):
 * - `outline`: the name, ~0.06
 * - `vibe`: the rings, ~0.26 (the band runs ~0.15-0.29)
 * - `lips`: the dot and its glow, ~0.58 (the band runs ~0.36-0.68)
 * - white highlights ~0.97
 *
 * The `vibe` band and the low end of the `lips` band are darkened towards the
 * background so they keep contrast against a light name.
 * `shade` (0-1, default 1) scales how much darker the shaded parts get;
 * lower it for very saturated colours that turn muddy when darkened.
 */
export function logoGradient({
  outline,
  vibe,
  lips,
  background,
  shade = 1,
}: {
  outline: string;
  vibe: string;
  lips: string;
  background: string;
  shade?: number;
}): LogoStop[] {
  return [
    { brightness: 0, color: outline },
    { brightness: 0.1, color: outline },
    { brightness: 0.18, color: mix(vibe, background, 0.5 * shade) },
    { brightness: 0.29, color: mix(vibe, background, 0.32 * shade) },
    { brightness: 0.36, color: mix(lips, background, 0.45 * shade) },
    { brightness: 0.45, color: mix(lips, background, 0.22 * shade) },
    { brightness: 0.56, color: lips },
    { brightness: 0.68, color: mix(lips, "#ffffff", 0.25) },
    { brightness: 0.97, color: "#f8f8f8" },
    { brightness: 1, color: "#ffffff" },
  ];
}

/** Where each part of the sidebar wordmark sits in the logo gradient map */
export const LOGO_BANDS = { letters: 0.06, rings: 0.26, dot: 0.58 } as const;

/** The colour the gradient map gives `brightness` (0-1), blended between stops */
export function logoColorAt(stops: LogoStop[], brightness: number): string {
  if (brightness <= stops[0].brightness) return stops[0].color;
  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1];
    const next = stops[i];
    if (brightness <= next.brightness) {
      const span = next.brightness - prev.brightness || 1;
      return mix(prev.color, next.color, (brightness - prev.brightness) / span);
    }
  }
  return stops[stops.length - 1].color;
}
