import { cn } from "@/lib/utils";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

/*
 * A page's own list down its left side (Settings' sections, Graphs, Stream
 * overlay): rows like the app's sidebar, so every list reads the same. The
 * chosen row has a line on its left and a tint; small headings in capitals
 * group rows; tools sit in a footer under a line.
 */

/** The column: rows scroll, the footer stays */
export function SideList({
  label,
  footer,
  narrow,
  className,
  children,
}: {
  label: string;
  footer?: ReactNode;
  /** Icons only (e.g. a narrow window) */
  narrow?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "flex shrink-0 flex-col border-r border-theme-border/60 text-left",
        narrow ? "w-12" : "w-52",
        className,
      )}
    >
      <div className="scrollbar min-h-0 flex-1 overflow-y-auto py-2">
        {children}
      </div>
      {footer && (
        <div className="flex items-center gap-1 border-t border-theme-border/60 px-2 py-2">
          {footer}
        </div>
      )}
    </nav>
  );
}

/** Small capitals over a group of rows */
export function SideListHeading({ children }: { children: ReactNode }) {
  return (
    <div className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.08em] text-theme-muted first:pt-1">
      {children}
    </div>
  );
}

/** The classes of a row (for rows that hold more than one button) */
export function sideRowClass(selected: boolean, className?: string) {
  return cn(
    "flex w-full items-center gap-2 border-l-2 text-[13px] text-theme-text transition-colors",
    selected
      ? "border-theme-primary bg-theme-primary/10"
      : "border-transparent hover:bg-theme-text/[0.04]",
    className,
  );
}

/** A row: an icon or light, a name and maybe a line under it, then `end` */
export const SideListItem = forwardRef<
  HTMLButtonElement,
  {
    selected: boolean;
    onClick: () => void;
    icon?: ReactNode;
    label: ReactNode;
    sub?: ReactNode;
    end?: ReactNode;
    /** Icons only */
    narrow?: boolean;
    dim?: boolean;
    /** Icons only while the window is narrow (under 1100px) */
    iconsWhenNarrow?: boolean;
  } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick">
>(function SideListItem(
  {
    selected,
    onClick,
    icon,
    label,
    sub,
    end,
    narrow,
    dim,
    iconsWhenNarrow,
    className,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-current={selected ? "true" : undefined}
      {...rest}
      className={sideRowClass(
        selected,
        cn(
          "text-left",
          narrow ? "h-10 justify-center" : "py-1.5 pl-3 pr-3",
          iconsWhenNarrow &&
            "justify-center pl-0 pr-0 [@media(min-width:1100px)]:justify-start [@media(min-width:1100px)]:pl-3 [@media(min-width:1100px)]:pr-3",
          dim && "text-theme-muted",
          className,
        ),
      )}
    >
      {icon && (
        <span
          className={cn(
            "grid shrink-0 place-items-center text-theme-muted transition-colors",
            selected && "text-theme-primary",
          )}
        >
          {icon}
        </span>
      )}
      {!narrow && (
        <span
          className={cn(
            "min-w-0 flex-1",
            iconsWhenNarrow && "hidden [@media(min-width:1100px)]:block",
          )}
        >
          <span className="block truncate">{label}</span>
          {sub && (
            <span className="block truncate text-[11.5px] text-theme-muted">
              {sub}
            </span>
          )}
        </span>
      )}
      {!narrow && end}
    </button>
  );
});
