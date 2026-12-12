import { cn } from "@/lib/utils";
import { ReactNode } from "react";

/**
 * Heading for a main-panel page, as the other pages' title bars: an icon
 * in a soft tinted tile, the title, an optional short muted line beside it
 * and optional actions on the right, with a line under.
 */
export default function PageHeader({
  icon,
  title,
  subtitle,
  actions,
  className,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  // As Settings' and the other pages' title bars: icon, title, a line under
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-3 border-b border-theme-border/60 pb-3",
        className,
      )}
    >
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-theme-primary/15 text-theme-primary">
        {icon}
      </div>
      <h1 className="shrink-0 text-xl font-bold text-theme-text">{title}</h1>
      {subtitle && (
        <p className="min-w-0 truncate text-xs text-theme-muted">{subtitle}</p>
      )}
      {actions && <div className="ml-auto shrink-0">{actions}</div>}
    </div>
  );
}
