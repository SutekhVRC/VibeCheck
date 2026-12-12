/*
 * Shape, shadow and font options a theme can pick in `decorations`.
 * ThemeProvider writes the chosen values into CSS variables / attributes.
 */

/** Ears on top of the main panels */
export type EarStyle = "none" | "cat" | "kitten" | "fox" | "horns" | "thorns";

export type CornerStyle = "round" | "sharp";

export type ShadowStyle = "glow" | "neon" | "hard" | "gloss" | "none";

export type FontStyle = "rounded" | "mono" | "sans" | "serif";

/** CSS box-shadow for each shadowed element (and the drop-shadow for images) */
type ShadowSet = {
  panel: string;
  button: string;
  pop: string;
  tooltip: string;
  /** Used inside CSS drop-shadow(), so it can't be "none" */
  drop: string;
};

// box-shadow values must stay valid inside a list (Tailwind adds ring
// shadows in front), so "no shadow" is written as a transparent shadow.
const NO_SHADOW = "0 0 #0000";

export const shadowStyles: Record<ShadowStyle, ShadowSet> = {
  glow: {
    panel: "0 8px 30px -12px rgb(var(--theme-secondary) / 0.35)",
    button: "0 4px 14px -4px rgb(var(--theme-primary) / 0.6)",
    pop: "0 10px 30px -8px rgb(var(--theme-secondary) / 0.45)",
    tooltip: "0 6px 20px -6px rgb(var(--theme-secondary) / 0.45)",
    drop: "0 0 25px rgb(var(--theme-primary) / 0.35)",
  },
  neon: {
    panel:
      "0 0 0 1px rgb(var(--theme-primary) / 0.35), 0 0 28px -6px rgb(var(--theme-primary) / 0.55)",
    button: "0 0 18px -2px rgb(var(--theme-primary) / 0.85)",
    // A glow but no ring: popups sit on the theme's own border, like keys
    pop: "0 10px 30px -8px rgb(var(--theme-secondary) / 0.55)",
    tooltip: "0 0 16px -2px rgb(var(--theme-secondary) / 0.7)",
    drop: "0 0 18px rgb(var(--theme-primary) / 0.6)",
  },
  hard: {
    panel: "6px 6px 0 0 rgb(var(--theme-primary))",
    button: "3px 3px 0 0 rgb(var(--theme-text))",
    pop: "4px 4px 0 0 rgb(var(--theme-primary))",
    tooltip: "3px 3px 0 0 rgb(var(--theme-primary))",
    drop: "4px 4px 0 rgb(var(--theme-primary))",
  },
  // Shiny like latex: a bright edge and a soft sheen along the top inside,
  // over a deep dark shadow
  gloss: {
    panel:
      "inset 0 1px 0 0 rgb(255 255 255 / 0.14), inset 0 22px 28px -22px rgb(var(--theme-secondary) / 0.28), 0 12px 32px -12px rgb(0 0 0 / 0.85)",
    button:
      "inset 0 1px 0 0 rgb(255 255 255 / 0.45), inset 0 -6px 10px -6px rgb(0 0 0 / 0.45), 0 4px 16px -4px rgb(var(--theme-primary) / 0.65)",
    pop: "inset 0 1px 0 0 rgb(255 255 255 / 0.16), 0 14px 34px -10px rgb(0 0 0 / 0.9)",
    tooltip:
      "inset 0 1px 0 0 rgb(255 255 255 / 0.18), 0 8px 22px -6px rgb(0 0 0 / 0.85)",
    drop: "0 0 20px rgb(var(--theme-primary) / 0.45)",
  },
  none: {
    panel: NO_SHADOW,
    button: NO_SHADOW,
    pop: NO_SHADOW,
    tooltip: NO_SHADOW,
    drop: "0 0 0 transparent",
  },
};

export const fontStacks: Record<FontStyle, string> = {
  rounded: `"Nunito", "Quicksand", "Varela Round", ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, sans-serif`,
  mono: `"JetBrains Mono", "Fira Code", "Cascadia Mono", ui-monospace, "DejaVu Sans Mono", monospace`,
  sans: `"Inter", "Segoe UI", system-ui, "Noto Sans", sans-serif`,
  serif: `"Cormorant Garamond", "EB Garamond", Garamond, "Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Noto Serif", serif`,
};
