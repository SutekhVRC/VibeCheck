import { tipAttrs } from "@/components/HoverTips";
import {
  DiagnosticsIcon,
  LookForToysIcon,
  SettingsIcon,
  ToysIcon,
} from "@/components/icons";
import { StatusIcon, toyPowerStatus } from "@/components/StatusIcon";
import Wordmark, { LogoMark } from "@/components/Wordmark";
import { useCoreEventContext } from "@/context/CoreEvents";
import { PANIC_HOTKEY } from "@/data/constants";
import {
  appExtensions,
  type ExtensionItem,
  type ExtensionPage,
  type ExtensionPageStatus,
  type NoteTone,
} from "@/extensions";
import { toyKey } from "@/hooks/useToys";
import { cn } from "@/lib/utils";
import { mix } from "@/theme/color";
import { useTheme } from "@/theme/ThemeProvider";
import type { FeVCToy } from "@bindings/FeVCToy";
import type { ToyPower } from "@bindings/ToyPower";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { type ComponentType, type ReactNode, useEffect, useState } from "react";

type SidebarProps = {
  toys: FeVCToy[];
  selectedToyKey: string | null;
  configSelected: boolean;
  onSelectToy: (toy: FeVCToy) => void;
  onToggleConfig: () => void;
  diagnosticsSelected: boolean;
  onToggleDiagnostics: () => void;
  /** Pages extensions add (src/extensions): a row with the pages at the
   * bottom, or a group in the device list (see ExtensionPage.placement) */
  extensionPages: ExtensionPage[];
  /** The extension page open, and which of its items (null: the page) */
  selectedExtension: { id: string; item: string | null } | null;
  onToggleExtensionPage: (id: string, item?: string | null) => void;
  canUpdate: boolean;
  version: string;
  /** Icon-only narrow bar instead of the full sidebar */
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

/*
 * The left column, one plain surface: the logo, the main controls carved
 * into it (power and stop), the toys as plain rows with Find toys under
 * them, device pages added by extensions, then the pages (Diagnostics,
 * Settings, extension pages) at the bottom. The community links are on
 * the status bar.
 * State is said by lights, icons and motion; words are in hover tips.
 * Collapses into a narrow icon column; the tips then carry the names.
 */
export default function Sidebar({
  toys,
  selectedToyKey,
  configSelected,
  onSelectToy,
  onToggleConfig,
  diagnosticsSelected,
  onToggleDiagnostics,
  extensionPages,
  selectedExtension,
  onToggleExtensionPage,
  canUpdate,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  const navPages = extensionPages.filter(
    (p) => (p.placement ?? "nav") === "nav",
  );
  const devicePages = extensionPages.filter((p) => p.placement === "devices");
  // Connected first, then saved (offline) ones
  const sorted = [
    ...toys.filter((t) => t.toy_connected),
    ...toys.filter((t) => !t.toy_connected),
  ];
  const tipSide = collapsed ? "right" : undefined;

  return (
    <nav
      aria-label="Hedon"
      className="theme-panel-layer flex min-h-0 min-w-0 flex-col rounded-tl-[9px] border-r border-theme-border/70"
    >
      {collapsed ? (
        // The app icon's mark doubles as the expand button
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Expand sidebar"
          aria-expanded={false}
          {...tipAttrs("Expand sidebar", { side: "right" })}
          className="group grid h-14 shrink-0 place-items-center text-theme-primary"
        >
          {/* Turns while hovered, and stops where it is when left */}
          <LogoMark
            mark={appExtensions.logoMark}
            className="h-8 w-8 animate-[spin_4s_linear_infinite] [animation-play-state:paused] group-hover:[animation-play-state:running] group-focus-visible:[animation-play-state:running] motion-reduce:animate-none"
          />
        </button>
      ) : (
        // Drags the window in Hedon's own frame
        <div
          data-tauri-drag-region="deep"
          className="flex h-14 shrink-0 items-center justify-center px-3"
        >
          <Wordmark
            badge={appExtensions.logoBadge}
            mark={appExtensions.logoMark}
            className="h-10 min-w-0"
          />
        </div>
      )}

      <ControlBand stacked={collapsed} />

      <div className="scrollbar flex min-h-0 flex-1 select-none flex-col overflow-y-auto overflow-x-hidden pb-2">
        {!collapsed && <GroupHeading>Toys</GroupHeading>}
        {collapsed && <div className="h-2 shrink-0" />}
        {sorted.map((toy) => (
          <ToyRow
            key={toyKey(toy)}
            toy={toy}
            collapsed={collapsed}
            selected={toyKey(toy) === selectedToyKey}
            onClick={() => onSelectToy(toy)}
          />
        ))}
        {toys.length === 0 && !collapsed && (
          <div className="px-3.5 py-1 text-xs text-theme-muted">
            No toys yet
          </div>
        )}
        <FindToys collapsed={collapsed} />

        {devicePages.map((page) => (
          <DevicePageGroup
            key={page.id}
            page={page}
            collapsed={collapsed}
            selectedItem={
              selectedExtension?.id == page.id
                ? selectedExtension.item
                : undefined
            }
            onOpen={(item) => onToggleExtensionPage(page.id, item)}
          />
        ))}
      </div>

      <div className="shrink-0 border-t border-theme-border/60 py-1.5">
        {navPages.map((page) => (
          <NavRow
            key={page.id}
            label={page.label}
            Icon={page.Icon}
            collapsed={collapsed}
            tipSide={tipSide}
            selected={selectedExtension?.id == page.id}
            onClick={() => onToggleExtensionPage(page.id)}
          />
        ))}
        <NavRow
          label="Diagnostics"
          tip="Live values from VRChat"
          Icon={DiagnosticsIcon}
          collapsed={collapsed}
          tipSide={tipSide}
          selected={diagnosticsSelected}
          onClick={onToggleDiagnostics}
        />
        <NavRow
          label="Settings"
          tip={canUpdate ? "An update is ready" : undefined}
          Icon={SettingsIcon}
          collapsed={collapsed}
          tipSide={tipSide}
          selected={configSelected}
          onClick={onToggleConfig}
          light={canUpdate}
        />
      </div>
      {/* Collapsing and expanding, apart from the pages */}
      <div className="shrink-0 border-t border-theme-border/60 py-1">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          {...(collapsed ? tipAttrs("Expand sidebar", { side: "right" }) : {})}
          className={cn(
            "flex w-full items-center border-l-2 border-transparent text-left text-sm text-theme-muted transition-colors hover:bg-theme-text/[0.04] hover:text-theme-text",
            collapsed ? "h-9 justify-center" : "gap-2 py-1 pl-3 pr-3.5",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-5 w-5" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">Collapse</span>
            </>
          )}
        </button>
      </div>
    </nav>
  );
}

function GroupHeading({
  children,
  count,
}: {
  children: ReactNode;
  count?: number;
}) {
  return (
    <div className="flex shrink-0 items-center justify-between px-3.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.08em] text-theme-muted">
      <span>{children}</span>
      {count != null && <span>{count}</span>}
    </div>
  );
}

/**
 * Power and stop, as one band carved into the sidebar (styles in
 * index.css, .control-band). Power: a ring that sweeps round and glows
 * green while on; part of it turns, amber, while reconnecting. Stop: a
 * square in a red ring; pressed, a ripple, then it glows red with ▶ until
 * resumed, and power can't be pressed meanwhile.
 */
function ControlBand({ stacked }: { stacked: boolean }) {
  const {
    isEnabled,
    isReconnecting,
    toggleIsEnabled,
    isPanicked,
    panicStop,
    resumeFromPanic,
  } = useCoreEventContext();
  const [pressed, setPressed] = useState(0);
  const side = stacked ? "right" : "bottom";
  const powerTip = isReconnecting
    ? "Reconnecting…"
    : isPanicked
      ? "Resume the toys first"
      : isEnabled
        ? "Hedon is on: click to turn off"
        : "Hedon is off: click to turn on";
  const stopTip = isPanicked
    ? "All toys are stopped: click to resume"
    : `Stop all toys (${PANIC_HOTKEY})`;

  return (
    <div className={cn("control-band", stacked && "is-stacked")}>
      <button
        type="button"
        onClick={toggleIsEnabled}
        disabled={isReconnecting || isPanicked}
        aria-busy={isReconnecting}
        aria-pressed={isEnabled}
        aria-label={isEnabled ? "Turn Hedon off" : "Turn Hedon on"}
        {...tipAttrs(powerTip, { side })}
        className={cn(
          "band-half band-power",
          isEnabled && !isReconnecting && "is-on",
          isReconnecting && "is-busy",
          isPanicked && "is-locked",
        )}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle className="ring" cx="12" cy="12" r="11" />
          <circle className="arc" cx="12" cy="12" r="11" />
          <path className="glyph" d="M12 6.5v5.5" />
          <path className="glyph" d="M8.2 8.6a5.2 5.2 0 1 0 7.6 0" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => {
          setPressed((n) => n + 1);
          if (isPanicked) resumeFromPanic();
          else panicStop();
        }}
        aria-label={isPanicked ? "Resume toys" : "Stop all toys"}
        aria-pressed={isPanicked}
        {...tipAttrs(stopTip, { side })}
        className={cn(
          "band-half band-stop",
          isPanicked && "is-stopped",
          pressed > 0 && "is-pressed",
        )}
      >
        {/* A new ripple for each press */}
        <span key={pressed} className="ripple" />
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle className="ring" cx="12" cy="12" r="11" />
          <rect
            className="square"
            x="7.6"
            y="7.6"
            width="8.8"
            height="8.8"
            rx="1.6"
          />
          <path className="resume" d="M10 7.6v8.8l7-4.4z" />
        </svg>
      </button>
    </div>
  );
}

/** The classes of a sidebar row: selected rows get a line on their left */
function rowClass(selected: boolean, collapsed: boolean) {
  return cn(
    "group flex w-full shrink-0 items-center border-l-2 text-left text-sm transition-colors",
    collapsed ? "h-11 justify-center" : "gap-2 py-1.5 pl-3 pr-3.5",
    selected
      ? "border-theme-primary bg-theme-primary/10 text-theme-text"
      : "border-transparent text-theme-text hover:bg-theme-text/[0.04]",
  );
}

function ToyRow({
  toy,
  selected,
  collapsed,
  onClick,
}: {
  toy: FeVCToy;
  selected: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const { colors } = useTheme().theme;
  const power = toy.toy_power;
  const battery = typeof power === "object" ? power.Battery : null;
  const powerText =
    battery !== null
      ? `${Math.round(battery * 100)}%`
      : power === "NoBattery"
        ? "no battery"
        : power === "Pending"
          ? "battery pending"
          : "offline";
  const light = (
    <span
      className={cn(
        "h-[7px] w-[7px] shrink-0 rounded-full",
        toy.toy_connected ? "bg-theme-success" : "bg-theme-border",
      )}
    />
  );

  if (collapsed) {
    return (
      <button
        onClick={onClick}
        aria-pressed={selected}
        aria-label={toy.toy_name}
        {...tipAttrs(powerText, { title: toy.toy_name, side: "right" })}
        className={cn(rowClass(selected, true), "relative")}
      >
        <ToysIcon
          className={cn(
            "h-5 w-5",
            toy.toy_connected ? "text-theme-primary" : "text-theme-muted",
          )}
        />
        {battery !== null && (
          <span
            className="absolute bottom-2 right-3.5 h-2 w-2 rounded-full ring-2 ring-theme-background"
            style={{ background: mix(colors.danger, colors.success, battery) }}
          />
        )}
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={rowClass(selected, false)}
    >
      {light}
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          !toy.toy_connected && "text-theme-muted",
        )}
      >
        {toy.toy_name}
      </span>
      <PowerLabel power={toy.toy_power} />
    </button>
  );
}

/** Battery percentage (coloured from red to green) or a short state */
function PowerLabel({ power }: { power: ToyPower }) {
  return <StatusIcon {...toyPowerStatus(power)} />;
}

/** Seconds left in a scan of `seconds` (null: not scanning, or no limit) */
function useScanLeft(isScanning: boolean, seconds: number) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!isScanning || seconds <= 0) {
      setLeft(null);
      return;
    }
    const end = Date.now() + seconds * 1000;
    const tick = () =>
      setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [isScanning, seconds]);
  return left;
}

/**
 * Find toys: a full-width button under the toys. While searching, a
 * spinner, the seconds left and a line that empties over the scan's
 * length (or pulses when it has none); clicking again stops.
 */
function FindToys({ collapsed }: { collapsed: boolean }) {
  const { isScanning, toggleScan, config } = useCoreEventContext();
  const seconds = config?.scan_length ?? 30;
  const left = useScanLeft(isScanning, seconds);
  const text = useTheme().theme.text;

  const progress = (
    <div className="mx-2.5 mb-1 h-0.5 shrink-0 overflow-hidden rounded-full bg-theme-border/50">
      {/* Mounted for each scan, so it restarts */}
      {seconds > 0 ? (
        <div
          className="h-full animate-scan-progress rounded-full bg-theme-primary"
          style={{ animationDuration: `${seconds}s` }}
        />
      ) : (
        <div className="h-full w-full animate-pulse rounded-full bg-theme-primary" />
      )}
    </div>
  );
  const icon = isScanning ? (
    <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-theme-primary/30 border-t-theme-primary" />
  ) : (
    <LookForToysIcon className="h-4 w-4 shrink-0" />
  );

  return (
    <>
      <button
        type="button"
        onClick={toggleScan}
        aria-label={isScanning ? "Stop searching" : text.scanButton}
        {...(collapsed
          ? tipAttrs(isScanning ? `${text.scanning}…` : text.scanButton, {
              side: "right",
            })
          : isScanning
            ? tipAttrs("Click to stop")
            : {})}
        className={cn(
          "mt-1.5 flex shrink-0 items-center rounded-md bg-theme-raised text-sm font-semibold text-theme-text transition-colors hover:bg-theme-primary/15",
          collapsed ? "mx-2 h-9 justify-center" : "mx-2.5 gap-2 px-2.5 py-1.5",
        )}
      >
        {icon}
        {!collapsed && (
          <>
            <span className="truncate">
              {isScanning ? text.scanning : text.scanButton}
            </span>
            {left != null && (
              <span className="ml-auto text-xs font-normal tabular-nums text-theme-muted">
                {left} s
              </span>
            )}
          </>
        )}
      </button>
      <div className="h-1.5 shrink-0" />
      {/* Only while searching: at rest it would read as a divider */}
      {isScanning && progress}
    </>
  );
}

/** A page without items */
function useNoItems(): ExtensionItem[] {
  return [];
}

/** A page without a state on its row */
function useNoStatus(): ExtensionPageStatus {
  return {};
}

const NOTE_TONE: Record<NoteTone, string> = {
  success: "text-theme-success",
  warning: "text-theme-warning",
  danger: "text-theme-danger",
};

const LIGHT_TONE: Record<NoteTone, string> = {
  success: "bg-theme-success status-light-live",
  warning: "bg-theme-warning",
  danger: "bg-theme-danger",
};

/** A device row's light, as a toy row's: its note's colour, grey without */
function NoteLight({ tone }: { tone?: NoteTone }) {
  return (
    <span
      className={cn(
        "h-[7px] w-[7px] shrink-0 rounded-full",
        tone ? LIGHT_TONE[tone] : "bg-theme-border",
      )}
    />
  );
}

/** A row's note at its end, coloured by its tone (an icon, if it has one) */
function RowNote({
  note,
  tone,
  Icon,
}: {
  note?: string;
  tone?: NoteTone;
  Icon?: ComponentType<{ className?: string }>;
}) {
  if (!note) return null;
  if (Icon) return <StatusIcon Icon={Icon} tone={tone} tip={note} />;
  return (
    <span
      className={cn(
        "shrink-0 text-xs",
        tone ? NOTE_TONE[tone] : "text-theme-muted",
      )}
    >
      {note}
    </span>
  );
}

/**
 * A device-list page: its group heading (if it has one), the page's row,
 * and its items as rows under it
 */
function DevicePageGroup({
  page,
  collapsed,
  selectedItem,
  onOpen,
}: {
  page: ExtensionPage;
  collapsed: boolean;
  /** undefined: this page isn't open; null: the page itself is */
  selectedItem: string | null | undefined;
  onOpen: (item: string | null) => void;
}) {
  const useItems = page.useItems ?? useNoItems;
  const useStatus = page.useStatus ?? useNoStatus;
  const items = useItems();
  const status = useStatus();

  if (collapsed) {
    return (
      <>
        <div className="mx-auto my-1.5 h-px w-8 shrink-0 bg-theme-border" />
        <button
          onClick={() => onOpen(null)}
          aria-pressed={selectedItem === null}
          aria-label={page.label}
          {...tipAttrs(status.note ?? page.label, {
            title: page.label,
            side: "right",
          })}
          className={rowClass(selectedItem === null, true)}
        >
          <page.Icon className="h-5 w-5 text-theme-primary" />
        </button>
      </>
    );
  }

  return (
    <>
      {page.group && (
        <GroupHeading count={items.length}>{page.group}</GroupHeading>
      )}
      <button
        onClick={() => onOpen(null)}
        aria-pressed={selectedItem === null}
        className={rowClass(selectedItem === null, false)}
      >
        <NoteLight tone={status.noteTone} />
        <span className="min-w-0 flex-1 truncate">
          {page.group ? (page.shortLabel ?? page.label) : page.label}
        </span>
        <RowNote
          note={status.note}
          tone={status.noteTone}
          Icon={status.noteIcon}
        />
      </button>
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onOpen(item.id)}
          aria-pressed={selectedItem === item.id}
          className={cn(rowClass(selectedItem === item.id, false), "pl-7")}
        >
          <NoteLight tone={item.noteTone} />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          <RowNote note={item.note} tone={item.noteTone} Icon={item.noteIcon} />
        </button>
      ))}
    </>
  );
}

/** A page at the bottom: Diagnostics, Settings, or an extension's */
function NavRow({
  label,
  tip,
  Icon,
  collapsed,
  tipSide,
  selected,
  onClick,
  light,
}: {
  label: string;
  tip?: string;
  Icon: ComponentType<{ className?: string }>;
  collapsed: boolean;
  tipSide?: "right";
  selected: boolean;
  onClick: () => void;
  /** A small green light on its icon (e.g. an update is ready) */
  light?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      {...(collapsed || tip
        ? tipAttrs(tip ?? label, {
            title: collapsed && tip ? label : undefined,
            side: tipSide,
          })
        : {})}
      className={rowClass(selected, collapsed)}
    >
      <span className="relative shrink-0">
        <Icon
          className={cn(
            collapsed ? "h-5 w-5" : "h-4 w-4",
            selected ? "text-theme-primary" : "text-theme-secondary",
          )}
        />
        {light && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-theme-success ring-2 ring-theme-background" />
        )}
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
    </button>
  );
}
