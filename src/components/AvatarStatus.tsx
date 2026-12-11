import { useAvatarCatalog } from "@/context/AvatarCatalog";
import IconButton from "@/layout/IconButton";
import Tooltip from "@/layout/Tooltip";
import { RefreshCw } from "lucide-react";

/**
 * A quiet line saying whether Hedon can see the current avatar's
 * parameters (for the picker and warnings), with a refresh button.
 */
export default function AvatarStatus() {
  const { catalog, refresh } = useAvatarCatalog();

  const text =
    catalog.status === "Ready"
      ? `Your avatar: ${catalog.parameters.length} ${
          catalog.parameters.length === 1 ? "parameter" : "parameters"
        }`
      : catalog.status === "Reading"
        ? "Reading your avatar from VRChat..."
        : catalog.status === "Looking"
          ? "Looking for VRChat..."
          : "Avatar parameters unavailable: VRChat not found";

  const tooltip =
    catalog.status === "Searching"
      ? "Hedon reads your avatar's parameters from VRChat to help with setup. Start VRChat with OSC on (Action Menu > Options > OSC)."
      : "Read from VRChat over OSCQuery. Hedon notices avatar changes on its own; refresh if something looks out of date.";

  return (
    <div className="flex min-w-0 items-center gap-1.5 text-xs font-normal normal-case tracking-normal text-theme-muted">
      <Tooltip text={tooltip}>
        <span className="truncate">{text}</span>
      </Tooltip>
      <IconButton tip="Read the avatar again" size="xs" onClick={refresh}>
        <RefreshCw
          className={
            catalog.status === "Reading" || catalog.status === "Looking"
              ? "h-3 w-3 animate-spin"
              : "h-3 w-3"
          }
        />
      </IconButton>
    </div>
  );
}
