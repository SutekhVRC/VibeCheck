import { cn } from "@/lib/utils";
import { useTheme } from "@/theme/ThemeProvider";
import type { Theme } from "@/theme/types";

/** Small preview card drawn in the theme's own colours */
function ThemePreview({ theme }: { theme: Theme }) {
  const c = theme.colors;
  const Icon = theme.decorations.icon;
  return (
    <div
      className="flex h-12 items-center gap-2 rounded-md border px-2"
      style={{ background: c.background, borderColor: c.border }}
    >
      <div
        className="flex h-8 flex-1 items-center gap-1.5 rounded px-2"
        style={{ background: c.surface }}
      >
        <Icon className="h-4 w-4 shrink-0" style={{ color: c.primary }} />
        {[c.primary, c.secondary, c.success, c.danger].map((color, i) => (
          <span
            key={i}
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ background: color }}
          />
        ))}
      </div>
    </div>
  );
}

/** Theme chooser for Settings. Applies (and saves) instantly. */
export default function ThemePicker() {
  const { theme: active, themes, setThemeId } = useTheme();
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
      {themes.map((theme) => {
        const selected = theme.id === active.id;
        return (
          <button
            key={theme.id}
            type="button"
            onClick={() => setThemeId(theme.id)}
            aria-pressed={selected}
            className={cn(
              "flex flex-col gap-1.5 rounded-[10px] border p-1.5 text-left text-[13px] transition-colors",
              selected
                ? "border-theme-primary bg-theme-primary/10 shadow-[0_0_0_3px_rgb(var(--theme-primary)/0.15)]"
                : "border-transparent hover:border-theme-border hover:bg-theme-raised/60",
            )}
          >
            <ThemePreview theme={theme} />
            <span
              className={cn(
                "px-1",
                selected
                  ? "font-semibold text-theme-primary"
                  : "text-theme-text",
              )}
            >
              {theme.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
