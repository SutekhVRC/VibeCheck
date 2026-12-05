import { tipAttrs } from "@/components/HoverTips";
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
    <button
      type="button"
      onClick={openBrowser}
      aria-label={tooltip.text}
      {...tipAttrs(tooltip.text)}
      className="grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-theme-raised"
    >
      <img
        alt=""
        className={cn(
          className,
          "opacity-60 transition-opacity [button:hover_&]:opacity-100",
        )}
        src={src}
      />
    </button>
  );
}
