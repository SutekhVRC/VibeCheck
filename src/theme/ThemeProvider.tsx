import { useCoreEventContext } from "@/context/CoreEvents";
import { createContext, ReactNode, useContext, useLayoutEffect } from "react";
import { toChannels } from "./color";
import { patternStrength, patternUrl } from "./patterns";
import { getTheme, themes } from "./registry";
import { fontStacks, shadowStyles } from "./styles";
import type { Theme } from "./types";

/** "onAccent" -> "on-accent" */
function kebab(s: string) {
  return s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/*
 * Writes a theme onto <html>:
 * - every colour as a --theme-<role> CSS variable ("r g b"), which the
 *   Tailwind `theme-*` colours and index.css read
 * - data-ears / data-pattern / data-corners attributes and --theme-pattern
 *   for decorations
 * - --theme-shadow-* and --theme-font for the shadow and font styles
 * - color-scheme and the dark/light class for native controls and shadcn
 */
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  for (const [role, hex] of Object.entries(theme.colors)) {
    root.style.setProperty(`--theme-${kebab(role)}`, toChannels(hex));
  }
  root.style.setProperty(
    "--theme-pattern",
    patternUrl(theme.decorations.pattern),
  );
  root.style.setProperty(
    "--theme-pattern-opacity",
    String(patternStrength(theme.decorations.pattern)),
  );
  root.dataset.ears = theme.decorations.ears;
  root.dataset.pattern = theme.decorations.pattern;
  root.dataset.corners = theme.decorations.corners;

  const shadows = shadowStyles[theme.decorations.shadows];
  for (const [name, value] of Object.entries(shadows)) {
    root.style.setProperty(`--theme-shadow-${name}`, value);
  }
  root.style.setProperty("--theme-font", fontStacks[theme.decorations.font]);
  root.style.colorScheme = theme.scheme;
  root.classList.toggle("dark", theme.scheme === "dark");
  root.classList.toggle("light", theme.scheme === "light");
}

type ThemeContextValue = {
  theme: Theme;
  themes: Theme[];
  setThemeId: (id: string) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Most the background art shows (shapes' alpha at full strength) */
const ART_MAX = 0.5;

/**
 * Writes the See-through and Background art settings onto <html> as
 * --panel-opacity (1 solid), --art (0 to ART_MAX) and data-glass / data-art,
 * which index.css reads. Settings > Appearance also calls it while a slider
 * is dragged, so the change shows before it's saved.
 */
export function applySurfaces(panelOpacity: number, backgroundArt: number) {
  const root = document.documentElement;
  const opacity = Math.min(1, Math.max(0.4, panelOpacity));
  const art = Math.min(1, Math.max(0, backgroundArt));
  root.style.setProperty("--panel-opacity", String(opacity));
  root.style.setProperty("--art", String(art * ART_MAX));
  root.toggleAttribute("data-glass", opacity < 1);
  root.toggleAttribute("data-art", art > 0);
}

/*
 * The theme is saved in Config.json (`theme`), so it survives updates. A
 * theme id that doesn't exist shows the default theme (getTheme).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { config, configLoaded, saveConfig } = useCoreEventContext();
  const theme = getTheme(config?.theme);

  // Layout effect: applied before the first paint, so no flash of no colours
  useLayoutEffect(() => applyTheme(theme), [theme]);
  const panelOpacity = config?.panel_opacity ?? 1;
  const backgroundArt = config?.background_art ?? 0;
  useLayoutEffect(
    () => applySurfaces(panelOpacity, backgroundArt),
    [panelOpacity, backgroundArt],
  );

  function setThemeId(id: string) {
    saveConfig({ theme: getTheme(id).id });
  }

  // Wait for the config, so the saved theme shows from the first paint
  // instead of the default flashing first
  if (!configLoaded) return null;

  return (
    <ThemeContext.Provider value={{ theme, themes, setThemeId }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
