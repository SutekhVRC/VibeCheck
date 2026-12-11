import IconButton from "@/layout/IconButton";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { ObjectValues } from "@/utils";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { INVOKE, TOOLTIP } from "../data/constants";

type ExternalLogoProps = {
  src: string;
  tooltip: ObjectValues<typeof TOOLTIP>;
  className?: string;
};

/** A link out (Discord, the VRChat group, GitHub) as its logo */
export default function ExternalLogo({
  src,
  tooltip,
  className = "h-6",
}: ExternalLogoProps) {
  async function openBrowser() {
    try {
      await invoke(INVOKE.OPEN_BROWSER, { link: tooltip.link });
    } catch (e) {
      toast.error(`Could not open browser\n${errorText(e)}`);
    }
  }
  return (
    <IconButton tip={tooltip.text} size="sm" onClick={openBrowser}>
      <img
        alt=""
        className={cn(
          className,
          "opacity-60 transition-opacity [button:hover_&]:opacity-100",
        )}
        src={src}
      />
    </IconButton>
  );
}
