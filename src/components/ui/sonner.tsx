import LiveMark from "@/components/LiveMark";
import { useTheme } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/types";
import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/*
 * Sonner styles toasts through CSS variables on the toaster element. Every
 * toast is the app's popup panel (raised, the theme's border, corners and
 * shadow, normal text); what kind it is shows only in its icon: Hedon's
 * mark, spinning, in that kind's colour.
 */
function toastVars(c: Required<ThemeColors>, sharp: boolean): CSSProperties {
  return {
    "--normal-bg": c.raised,
    "--normal-border": c.border,
    "--normal-text": c.text,
    "--border-radius": sharp ? "0" : "10px",
    // Sonner sets its own font stack; use the theme's font instead
    fontFamily: "inherit",
  } as CSSProperties;
}

function Mark({ color }: { color: string }) {
  return <LiveMark state="on" color={color} className="h-5 w-5" />;
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Sonner
      theme={theme.scheme}
      style={toastVars(c, theme.decorations.corners === "sharp")}
      icons={{
        success: <Mark color={c.success} />,
        info: <Mark color={c.info} />,
        warning: <Mark color={c.warning} />,
        error: <Mark color={c.danger} />,
      }}
      toastOptions={{
        style: {
          // Error messages put backend details on a second line with "\n"
          whiteSpace: "pre-line",
          fontSize: "13px",
          // Same look as other popups for the theme's shadow style
          boxShadow: "var(--theme-shadow-pop)",
        },
        classNames: {
          description: "!text-theme-muted",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
