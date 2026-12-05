import { cn } from "@/lib/utils";
import type { ToyPower } from "@bindings/ToyPower";
import type { ComponentType } from "react";
import { tipAttrs } from "./HoverTips";
import {
  StatusBatteryFullIcon,
  StatusBatteryHalfIcon,
  StatusBatteryLowIcon,
  StatusNoBatteryIcon,
  StatusOfflineIcon,
  StatusWaitingIcon,
} from "./icons";

/** A status's colour */
export type StatusTone = "success" | "warning" | "danger" | "muted" | "primary";

/** A status shown as an icon, its words in the tip */
export type StatusMark = {
  Icon: ComponentType<{ className?: string }>;
  tone?: StatusTone;
  /** What it means, in words (the tip, and for screen readers) */
  tip: string;
};

const TONE: Record<StatusTone, string> = {
  success: "text-theme-success",
  warning: "text-theme-warning",
  danger: "text-theme-danger",
  muted: "text-theme-muted",
  primary: "text-theme-primary",
};

/** A status (connected, offline, a battery level) as an icon in its colour */
export function StatusIcon({
  Icon,
  tone = "muted",
  tip,
  className,
}: StatusMark & { className?: string }) {
  return (
    <span
      role="img"
      aria-label={tip}
      {...tipAttrs(tip)}
      className={cn("inline-grid shrink-0 place-items-center", TONE[tone])}
    >
      <Icon className={cn("h-4 w-4", className)} />
    </span>
  );
}

/** A battery level (0 to 1) as a status: fuller and greener as it's higher */
export function batteryStatus(level: number): StatusMark {
  const tip = `Battery ${Math.round(level * 100)}%`;
  if (level >= 0.5)
    return { Icon: StatusBatteryFullIcon, tone: "success", tip };
  if (level >= 0.2)
    return { Icon: StatusBatteryHalfIcon, tone: "warning", tip };
  return { Icon: StatusBatteryLowIcon, tone: "danger", tip };
}

/** A toy's power as a status: its battery, mains, waiting or offline */
export function toyPowerStatus(power: ToyPower): StatusMark {
  if (power === "Offline")
    return { Icon: StatusOfflineIcon, tone: "muted", tip: "Offline" };
  if (power === "Pending")
    return {
      Icon: StatusWaitingIcon,
      tone: "muted",
      tip: "Reading the battery",
    };
  if (power === "NoBattery")
    return { Icon: StatusNoBatteryIcon, tone: "muted", tip: "No battery" };
  return batteryStatus(power.Battery);
}
