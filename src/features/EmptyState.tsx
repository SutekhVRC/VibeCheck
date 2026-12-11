import LiveMark from "@/components/LiveMark";
import { useCoreEventContext } from "@/context/CoreEvents";
import { INVOKE } from "@/data/constants";
import Button from "@/layout/Button";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { useTheme } from "@/theme/ThemeProvider";
import type { FeBrowserLink } from "@bindings/FeBrowserLink";
import { invoke } from "@tauri-apps/api/core";
import { BookOpen, Check, Power, Search } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

/*
 * Main panel when no toys are online: the app's mark (its rings spinning
 * once Hedon is on, pulsing out waves while scanning; see LiveMark) above a
 * getting-started checklist that ticks itself off as the app is turned on
 * and toys are found. Once one is found, "Connect a toy" ticks off, then
 * the checklist fades and folds away while the mark grows into the middle:
 * with toys online and nothing picked, the panel is just the mark.
 */
const FOLD_AFTER_MS = 1100;

export default function EmptyState({ found = false }: { found?: boolean }) {
  const {
    isEnabled,
    isReconnecting,
    isScanning,
    toggleIsEnabled,
    toggleScan,
    autoEnableOnScan,
  } = useCoreEventContext();
  const themeText = useTheme().theme.text;
  // Folded away: a moment after a toy's found, so its tick is seen first
  // (at once if there were toys already)
  const [folded, setFolded] = useState(found);
  useEffect(() => {
    if (!found) {
      setFolded(false);
      return;
    }
    const timer = window.setTimeout(() => setFolded(true), FOLD_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [found]);

  // This screen only shows while no toys are online, so the first unfinished
  // step is turning the app on, then finding a toy.
  const current = !isEnabled ? 1 : found ? 3 : 2;

  return (
    // my-auto, not justify-center: centred when it fits, and scrollable
    // from the top when the window is too short for it
    <div className="flex w-full flex-col overflow-y-auto px-4 py-6">
      <div className="my-auto flex w-full flex-col items-center">
        <LiveMark
          state={!isEnabled ? "off" : isScanning ? "scanning" : "on"}
          className={cn(
            "shrink-0 transition-[width,height,margin] duration-1000 ease-in-out motion-reduce:transition-none",
            // Room for the scanning waves, which spread about 50px past it
            folded ? "my-0 h-32 w-32" : "my-8 h-28 w-28",
          )}
        />

        {/* Rows from 1fr to 0fr: its height eases to nothing */}
        <div
          aria-hidden={folded}
          className={cn(
            "grid w-full transition-[grid-template-rows,opacity,visibility] duration-1000 ease-in-out motion-reduce:transition-none",
            folded
              ? "invisible grid-rows-[0fr] opacity-0"
              : "visible grid-rows-[1fr] opacity-100",
          )}
        >
          <div className="flex min-h-0 w-full flex-col items-center gap-6 overflow-hidden pt-6">
            <ol className="flex w-full max-w-md flex-col gap-1 rounded-2xl border border-theme-border/60 bg-theme-raised p-2 text-left text-sm">
              <Step
                number={1}
                state={isEnabled ? "done" : "current"}
                title="Turn on Hedon"
                detail="Connects to VRChat over OSC"
                action={
                  <Button
                    onClick={toggleIsEnabled}
                    disabled={isReconnecting}
                    variant={isEnabled ? "secondary" : "primary"}
                    className="m-0 flex w-full items-center gap-1.5 whitespace-nowrap px-3 py-0.5 text-sm"
                  >
                    <Power
                      className={cn(
                        "h-3.5 w-3.5",
                        isEnabled ? "text-theme-success" : "text-theme-primary",
                      )}
                    />
                    {isEnabled ? "Turn off" : "Turn on"}
                  </Button>
                }
              />
              <Step
                number={2}
                state={found ? "done" : current === 2 ? "current" : "upcoming"}
                title="Connect a toy"
                detail={
                  isScanning
                    ? "Searching for Bluetooth toys"
                    : !isEnabled && !autoEnableOnScan
                      ? "Turn Hedon on first"
                      : "Switch your toy on, then look for it"
                }
                action={
                  <Button
                    onClick={toggleScan}
                    variant={current === 2 ? "primary" : "secondary"}
                    className="m-0 flex w-full items-center gap-1.5 whitespace-nowrap px-3 py-0.5 text-sm"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {isScanning ? "Stop" : themeText.scanButton}
                  </Button>
                }
              />
              <Step
                number={3}
                state="upcoming"
                title="Set up your avatar"
                detail="Add contacts or SPS/TPS so VRChat can drive your toys"
                action={<GuidesButton />}
              />
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step({
  number,
  state,
  title,
  detail,
  action,
}: {
  number: number;
  state: "done" | "current" | "upcoming";
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <li
      className={cn(
        // Room for two lines of detail always, so changing words don't
        // change its height
        "flex min-h-[3.75rem] items-center gap-3 rounded-xl px-2 py-2",
        state === "current" && "bg-theme-primary/10",
      )}
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
          state === "done" &&
            "border-theme-success bg-theme-success text-theme-on-accent",
          state === "current" && "border-theme-primary text-theme-primary",
          state === "upcoming" && "border-theme-border text-theme-muted",
        )}
      >
        {state === "done" ? (
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        ) : (
          number
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "font-semibold",
            state === "done"
              ? "text-theme-muted line-through"
              : "text-theme-text",
          )}
        >
          {title}
        </div>
        <div className="text-xs text-theme-muted">{detail}</div>
      </div>
      {/* One width for every step's button, whatever it says now, so a
          click doesn't resize the row */}
      {action && <div className="w-36 shrink-0">{action}</div>}
    </li>
  );
}

/*
 * Opens the Hedon wiki, which has every setup guide (avatar setup,
 * connecting toys, app setup).
 */
function GuidesButton() {
  async function openGuides() {
    try {
      const link: FeBrowserLink = "GithubWiki";
      await invoke(INVOKE.OPEN_BROWSER, { link });
    } catch (e) {
      toast.error(`Could not open browser\n${errorText(e)}`);
    }
  }
  return (
    <Button
      variant="secondary"
      onClick={openGuides}
      className="m-0 flex w-full items-center gap-1.5 whitespace-nowrap px-3 py-0.5 text-sm"
    >
      <BookOpen className="h-3.5 w-3.5" />
      Guides
    </Button>
  );
}
