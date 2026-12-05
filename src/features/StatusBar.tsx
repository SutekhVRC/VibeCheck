import ExternalLogo from "@/components/ExternalLogo";
import { tipAttrs } from "@/components/HoverTips";
import {
  AboutIcon,
  StatusSearchingIcon,
  StatusWaitingIcon,
  ToysIcon,
  VrchatIcon,
} from "@/components/icons";
import {
  StatusIcon as StatusMarkIcon,
  toyPowerStatus,
} from "@/components/StatusIcon";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAvatarCatalog } from "@/context/AvatarCatalog";
import { useCoreEventContext } from "@/context/CoreEvents";
import { appExtensions } from "@/extensions";
import type {
  StatusBarItemState,
  StatusBarNav,
  StatusLight,
} from "@/extensions/types";
import { useSaveStatus } from "@/lib/saveStatus";
import { cn } from "@/lib/utils";
import type { FeVCToy } from "@bindings/FeVCToy";
import { useState } from "react";
import DiscordLogo from "../assets/discord-mark-white.svg";
import GithubLogo from "../assets/GitHub-Mark-Light-64px.png";
import VrchatLogo from "../assets/vrchat-192x192.png";
import { TOOLTIP } from "../data/constants";

/*
 * The status bar along the bottom of the window: how things are, as icons
 * with their light built in (green fine, amber partly, red a problem,
 * grey off), no words. Hover an icon for what its light means; click it
 * for a panel with the details and a link to its settings. Pages show
 * what you set; this shows how it's going.
 *
 * Saved first (a tick that draws itself on each save), then VRChat, toys,
 * anything an app built on VibeCheck adds (AppExtensions.statusItems);
 * on the right the community links (VRChat group, Discord, GitHub) and
 * About.
 */

type Props = {
  toys: FeVCToy[];
  version: string;
  appName: string;
  canUpdate: boolean;
  nav: StatusBarNav;
};

const LIGHT: Record<StatusLight, string> = {
  ok: "bg-theme-success",
  partial: "bg-theme-warning",
  problem: "bg-theme-danger",
  off: "bg-theme-border",
};

const extensionItems = appExtensions.statusItems ?? [];

export default function StatusBar({
  toys,
  version,
  appName,
  canUpdate,
  nav,
}: Props) {
  const vrchat = useVrchatItem(nav);
  const toysItem = useToysItem(toys);
  const about = useAboutItem(version, appName, canUpdate, nav);
  return (
    <footer
      aria-label="Status"
      className="flex h-9 shrink-0 items-center gap-1 rounded-b-[9px] border-t border-theme-border/70 bg-theme-background px-2"
    >
      <SavedIcon />
      <span className="mx-1.5 h-4 w-px bg-theme-border/60" />
      <StatusIcon item={vrchat} />
      <StatusIcon item={toysItem} />
      {extensionItems.map((item) => (
        <ExtensionStatus key={item.id} useItem={item.useItem} nav={nav} />
      ))}
      <span className="ml-auto" />
      {/* The community: the VRChat group, Discord, GitHub */}
      <ExternalLogo
        src={VrchatLogo}
        tooltip={TOOLTIP.VrChatGroup}
        className="h-4"
      />
      <ExternalLogo
        src={DiscordLogo}
        tooltip={TOOLTIP.Discord}
        className="h-3.5"
      />
      <ExternalLogo src={GithubLogo} tooltip={TOOLTIP.Github} className="h-4" />
      <span className="mx-1.5 h-4 w-px bg-theme-border/60" />
      <StatusIcon item={about} />
    </footer>
  );
}

function ExtensionStatus({
  useItem,
  nav,
}: {
  useItem: (nav: StatusBarNav) => StatusBarItemState | null;
  nav: StatusBarNav;
}) {
  const item = useItem(nav);
  return item ? <StatusIcon item={item} /> : null;
}

/** An icon with its light (and count), a tip, and a panel on click */
function StatusIcon({ item }: { item: StatusBarItemState }) {
  const [open, setOpen] = useState(false);
  const { Icon } = item;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${item.title}: ${item.tip}`}
          {...(open ? {} : tipAttrs(item.tip, { title: item.title }))}
          className={cn(
            "relative grid h-7 w-7 place-items-center rounded-md text-theme-muted transition-colors hover:bg-theme-raised hover:text-theme-text",
            open && "bg-theme-raised text-theme-text",
          )}
        >
          <Icon className="h-4 w-4" />
          <span
            className={cn(
              "absolute bottom-1 right-1 h-[7px] w-[7px] rounded-full ring-2 ring-theme-background",
              LIGHT[item.light],
              item.light === "ok" && "status-light-live",
            )}
          />
          {item.count != null && (
            <span className="absolute -right-0.5 -top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-theme-raised px-1 text-[9px] font-bold text-theme-text ring-2 ring-theme-background">
              {item.count}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-64 overflow-hidden rounded-xl border border-theme-border bg-theme-raised p-0 text-xs text-theme-text shadow-theme-tooltip"
      >
        <div className="flex items-center gap-2 border-b border-theme-border/60 px-3 py-2 text-sm font-semibold">
          <span
            className={cn("h-2 w-2 shrink-0 rounded-full", LIGHT[item.light])}
          />
          {item.title}
        </div>
        <div className="px-3 py-1.5 text-theme-muted">{item.tip}</div>
        {item.rows?.map((row) => (
          <div
            key={row.label}
            className="flex justify-between gap-3 px-3 py-1 text-theme-muted"
          >
            <span>{row.label}</span>
            {row.status ? (
              <StatusMarkIcon {...row.status} />
            ) : (
              <span className="truncate text-right text-theme-text">
                {row.value}
              </span>
            )}
          </div>
        ))}
        {item.link && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              item.link?.onClick();
            }}
            className="mt-1 w-full border-t border-theme-border/60 px-3 py-2 text-left text-theme-primary hover:bg-theme-surface"
          >
            {item.link.label} →
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Saved: faint at rest; on each save a tick draws itself and pulses
 * green; a failed save turns it red with the reason, until one works.
 */
function SavedIcon() {
  const save = useSaveStatus();
  const failed = save.state === "failed";
  const tip = failed
    ? `Couldn't save: ${save.error}`
    : save.state === "saved"
      ? "Saved"
      : "Changes save as you make them";
  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={tip}
      {...tipAttrs(tip, { title: failed ? "Not saved" : "Saved" })}
      className={cn(
        "grid h-7 w-7 place-items-center rounded-md",
        failed ? "text-theme-danger" : "text-theme-success",
      )}
    >
      <svg
        // A new element for each save, so its animation plays again
        key={save.count}
        viewBox="0 0 24 24"
        className={cn(
          "h-4 w-4",
          save.state === "saved" && "status-saved",
          save.state === "idle" && "opacity-40",
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {failed ? (
          <>
            <path d="M12 7v6" />
            <path d="M12 17h.01" />
          </>
        ) : (
          <path className="status-saved-tick" d="M20 6 9 17l-5-5" />
        )}
      </svg>
    </span>
  );
}

/** VRChat: whether its OSC data reaches VibeCheck */
function useVrchatItem(nav: StatusBarNav): StatusBarItemState {
  const { isEnabled, oscData, config } = useCoreEventContext();
  const { catalog } = useAvatarCatalog();
  const light: StatusLight = !isEnabled
    ? "off"
    : oscData === "Receiving"
      ? "ok"
      : oscData === "NotArriving"
        ? "problem"
        : "partial";
  const tip = !isEnabled
    ? "VibeCheck is off"
    : oscData === "Receiving"
      ? "VRChat's data is arriving"
      : oscData === "NotArriving"
        ? "VRChat's data isn't arriving"
        : "Waiting for VRChat";
  const net = config?.networking;
  const automatic = net?.mode === "OscQuery";
  const rows = [
    { label: "Connection", value: automatic ? "Automatic" : "Manual" },
    automatic && !net?.oscquery_port
      ? {
          label: "Listening",
          status: {
            Icon: StatusWaitingIcon,
            tone: "warning" as const,
            tip: "Starting",
          },
        }
      : {
          label: "Listening",
          value: automatic ? `port ${net?.oscquery_port}` : (net?.bind ?? ""),
        },
    catalog.status === "Ready"
      ? { label: "Avatar", value: `${catalog.parameters.length} parameters` }
      : {
          label: "Avatar",
          status:
            catalog.status === "Reading"
              ? {
                  Icon: StatusWaitingIcon,
                  tone: "warning" as const,
                  tip: "Reading its parameters",
                }
              : {
                  Icon: StatusSearchingIcon,
                  tone: "muted" as const,
                  tip: "Not found yet",
                },
        },
  ];
  return {
    Icon: VrchatIcon,
    light,
    tip,
    title: "VRChat",
    rows,
    link: { label: "Connection settings", onClick: nav.openSettings },
  };
}

/** Toys: green while any is connected; how many, and any offline */
function useToysItem(toys: FeVCToy[]): StatusBarItemState {
  const online = toys.filter((t) => t.toy_connected);
  const offline = toys.length - online.length;
  // Green with any toy connected: people keep toys they don't use at once
  const light: StatusLight = online.length > 0 ? "ok" : "off";
  const tip =
    toys.length === 0
      ? "No toys yet"
      : `${online.length} connected${offline > 0 ? `, ${offline} offline` : ""}`;
  const power = (t: FeVCToy) =>
    toyPowerStatus(t.toy_connected ? t.toy_power : "Offline");
  return {
    Icon: ToysIcon,
    light,
    tip,
    title: "Toys",
    count: online.length > 0 ? online.length : undefined,
    rows: toys.map((t) => ({ label: t.toy_name, status: power(t) })),
  };
}

/** About: the app's name and version; amber when an update is ready */
function useAboutItem(
  version: string,
  appName: string,
  canUpdate: boolean,
  nav: StatusBarNav,
): StatusBarItemState {
  return {
    Icon: AboutIcon,
    light: canUpdate ? "partial" : "off",
    tip: canUpdate ? "An update is ready" : `Version ${version}`,
    title: appName,
    // The version is the tip already, unless an update is ready
    rows: canUpdate ? [{ label: "Version", value: version }] : undefined,
    link: {
      label: canUpdate ? "Update in Settings" : "Settings",
      onClick: nav.openSettings,
    },
  };
}
