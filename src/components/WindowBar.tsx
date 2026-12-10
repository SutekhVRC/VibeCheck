import { tipAttrs } from "@/components/HoverTips";
import { cn } from "@/lib/utils";
import { appWindow } from "@/lib/windowFrame";
import { useEffect, useState, type ReactNode } from "react";

/*
 * The top of the window in Hedon's own frame (lib/windowFrame.ts): a slim
 * strip over the page that drags the window (double-click maximises), with minimise,
 * maximise and close on the right. Close does what the system's
 * close button does (Settings > General > Minimize on exit applies).
 */
export default function WindowBar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = appWindow();
    if (!win) return;
    const check = () =>
      win
        .isMaximized()
        .then(setMaximized)
        .catch(() => {});
    check();
    const unlisten = win.onResized(check);
    return () => {
      unlisten.then((stop) => stop()).catch(() => {});
    };
  }, []);

  return (
    <div
      data-tauri-drag-region="deep"
      className="flex h-7 shrink-0 select-none items-center justify-end gap-0.5 pr-1"
    >
      <WindowKey
        label="Minimise"
        onClick={() => appWindow()?.minimize()}
        icon={<path d="M3.5 8h9" />}
      />
      <WindowKey
        label={maximized ? "Restore" : "Maximise"}
        onClick={() => appWindow()?.toggleMaximize()}
        icon={
          maximized ? (
            <>
              <rect x="3.5" y="5.5" width="7" height="7" rx="1.3" />
              <path d="M6 5.5V4.8a1.3 1.3 0 0 1 1.3-1.3h3.9a1.3 1.3 0 0 1 1.3 1.3v3.9a1.3 1.3 0 0 1-1.3 1.3h-.7" />
            </>
          ) : (
            <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" />
          )
        }
      />
      <WindowKey
        label="Close"
        danger
        onClick={() => appWindow()?.close()}
        icon={<path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" />}
      />
    </div>
  );
}

function WindowKey({
  label,
  onClick,
  icon,
  danger,
}: {
  label: string;
  onClick: () => void;
  icon: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      {...tipAttrs(label, { side: "bottom" })}
      className={cn(
        "grid h-6 w-8 place-items-center rounded-md text-theme-muted transition-colors",
        danger
          ? "hover:bg-theme-danger hover:text-theme-on-accent"
          : "hover:bg-theme-raised hover:text-theme-text",
      )}
    >
      <svg
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {icon}
      </svg>
    </button>
  );
}
