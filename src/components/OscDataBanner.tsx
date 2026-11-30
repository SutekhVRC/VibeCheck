import { useCoreEventContext } from "@/context/CoreEvents";
import Button from "@/layout/Button";
import { AlertTriangle, X } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Says when VRChat is running but none of its OSC data reaches VibeCheck
 * (the backend decides, see src-tauri/src/osc/data_watch.rs). Goes away when
 * data arrives, VibeCheck is turned off, or it's dismissed.
 */
export default function OscDataBanner({
  onOpenSettings,
}: {
  /** Left out while Settings is already open */
  onOpenSettings?: () => void;
}) {
  const { oscData, config } = useCoreEventContext();
  const [dismissed, setDismissed] = useState(false);
  const notArriving = oscData === "NotArriving";

  // Dismissing only counts for this time
  useEffect(() => {
    if (!notArriving) setDismissed(false);
  }, [notArriving]);

  if (!notArriving || dismissed) return null;

  const manual = config?.networking.mode === "Manual";
  return (
    <div
      role="alert"
      className="flex shrink-0 items-start gap-3 rounded-2xl border border-theme-warning/60 bg-theme-warning/10 p-3 text-left text-sm"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-theme-warning" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-theme-text">
          No OSC data is arriving from VRChat
        </div>
        <div className="text-xs text-theme-muted">
          VRChat is running, but toys won&rsquo;t react until its data reaches
          VibeCheck. In VRChat, turn OSC off and on again (Action Menu &gt;
          Options &gt; OSC).{" "}
          {manual
            ? "If that doesn’t help, check that OSC Bind in Settings is the address VRChat sends to (127.0.0.1:9001 by default), or use Automatic."
            : "If that doesn’t help, use Manual under Settings > VRChat connection. A firewall blocking VibeCheck can also cause this."}
        </div>
      </div>
      {onOpenSettings && (
        <Button
          variant="secondary"
          onClick={onOpenSettings}
          className="m-0 shrink-0 whitespace-nowrap px-3 py-0.5 text-sm"
        >
          Open Settings
        </Button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setDismissed(true)}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-theme-muted transition-colors hover:bg-theme-raised hover:text-theme-text"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
