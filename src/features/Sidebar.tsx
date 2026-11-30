import ExternalLogo from "@/components/ExternalLogo";
import Loading from "@/components/Loading";
import ThemedLogo from "@/components/ThemedLogo";
import { useCoreEventContext } from "@/context/CoreEvents";
import { PANIC_HOTKEY, TOOLTIP } from "@/data/constants";
import type {
  ExtensionItem,
  ExtensionPage,
  ExtensionPageStatus,
  NoteTone,
} from "@/extensions";
import { toyKey } from "@/hooks/useToys";
import Button from "@/layout/Button";
import Switch from "@/layout/Switch";
import Tooltip from "@/layout/Tooltip";
import { cn } from "@/lib/utils";
import { mix } from "@/theme/color";
import PanelEars from "@/theme/PanelEars";
import ThemeIcon from "@/theme/ThemeIcon";
import { useTheme } from "@/theme/ThemeProvider";
import type { FeVCToy } from "@bindings/FeVCToy";
import type { ToyPower } from "@bindings/ToyPower";
import {
  Activity,
  LoaderCircle,
  Moon,
  OctagonX,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plug,
  Power,
  Search,
  Settings,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import DiscordLogo from "../assets/discord-mark-white.svg";
import GithubLogo from "../assets/GitHub-Mark-Light-64px.png";
import VibecheckLogo from "../assets/VibeCheck_logo.png";
import VrchatLogo from "../assets/vrchat-192x192.png";

/**
 * Collapsed bar: every control is the same 44px rounded square on one centre
 * line, so the narrow bar reads as a single uniform column.
 */
const ICON_SQUARE =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-all duration-200";

type SidebarProps = {
  toys: FeVCToy[];
  selectedToyKey: string | null;
  configSelected: boolean;
  onSelectToy: (toy: FeVCToy) => void;
  onToggleConfig: () => void;
  diagnosticsSelected: boolean;
  onToggleDiagnostics: () => void;
  /** Pages extensions add (src/extensions): a button next to Diagnostics,
   * or a row in the device list (see ExtensionPage.placement) */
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
 * Left column: logo, app on/off status, panic stop, toy list with scanning,
 * a row of extension pages' tools, Settings with Diagnostics beside it, and
 * a footer with community links and the version.
 * Collapses into a narrow icon-only bar; tooltips then carry the labels.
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
  version,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  const navPages = extensionPages.filter(
    (p) => (p.placement ?? "nav") === "nav",
  );
  const devicePages = extensionPages.filter((p) => p.placement === "devices");
  const connected = toys.filter((t) => t.toy_connected);
  const saved = toys.filter((t) => !t.toy_connected);

  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col gap-3",
        collapsed && "items-center",
      )}
    >
      {collapsed ? (
        // The logo tile doubles as the expand button: it shows the theme
        // icon, and swaps to the expand icon on hover
        <Tooltip text="Expand sidebar" side="right">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Expand sidebar"
            aria-expanded={false}
            className={cn(
              ICON_SQUARE,
              "group bg-theme-primary/15 text-theme-primary hover:bg-theme-primary/25",
            )}
          >
            <ThemeIcon className="h-6 w-6 group-hover:hidden" />
            <PanelLeftOpen className="hidden h-6 w-6 group-hover:block" />
          </button>
        </Tooltip>
      ) : (
        <div className="flex shrink-0 items-center justify-between gap-1">
          <ThemedLogo
            src={VibecheckLogo}
            className="h-14 min-w-0 flex-1 object-contain"
          />
          <Tooltip text="Collapse sidebar" side="bottom">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Collapse sidebar"
              aria-expanded={true}
              className="rounded-lg p-1.5 text-theme-muted transition-colors hover:bg-theme-raised hover:text-theme-primary"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      )}

      <StatusCard collapsed={collapsed} />

      <PanicButton collapsed={collapsed} />

      {/* Toy list + scan. Ears only fit on the full-width panel. */}
      <div
        className={cn(
          "theme-panel flex min-h-0 flex-1 flex-col",
          // Collapsed: 44px squares + 8px padding + 1px border on each side
          collapsed ? "w-[3.875rem]" : "theme-ears mt-2",
        )}
      >
        {!collapsed && <PanelEars />}
        <ToyListHeader collapsed={collapsed} />
        <div
          className={cn(
            // overflow-x-hidden: the list only ever scrolls vertically, so
            // never show a horizontal scrollbar
            "scrollbar flex min-h-0 flex-1 select-none flex-col overflow-y-auto overflow-x-hidden pb-2 pt-3",
            collapsed ? "items-center gap-2 px-2" : "gap-3 px-2",
          )}
        >
          {toys.length === 0 ? (
            !collapsed && <EmptyToyList />
          ) : collapsed ? (
            <>
              {connected.map((toy) => (
                <ToyIconButton
                  key={toyKey(toy)}
                  toy={toy}
                  selected={toyKey(toy) === selectedToyKey}
                  onClick={() => onSelectToy(toy)}
                />
              ))}
              {connected.length > 0 && saved.length > 0 && (
                <div className="my-0.5 h-px w-8 shrink-0 bg-theme-border" />
              )}
              {saved.map((toy) => (
                <ToyIconButton
                  key={toyKey(toy)}
                  toy={toy}
                  selected={toyKey(toy) === selectedToyKey}
                  onClick={() => onSelectToy(toy)}
                />
              ))}
            </>
          ) : (
            <>
              {connected.length > 0 && (
                <ToyGroup
                  title="Connected"
                  toys={connected}
                  selectedToyKey={selectedToyKey}
                  onSelectToy={onSelectToy}
                />
              )}
              {saved.length > 0 && (
                <ToyGroup
                  title="Saved"
                  toys={saved}
                  selectedToyKey={selectedToyKey}
                  onSelectToy={onSelectToy}
                />
              )}
            </>
          )}
          {devicePages.length > 0 && (
            <>
              {collapsed && toys.length > 0 && (
                <div className="my-0.5 h-px w-8 shrink-0 bg-theme-border" />
              )}
              {devicePages.map((page) =>
                collapsed ? (
                  <NavSquareButton
                    key={page.id}
                    label={page.label}
                    tooltip={page.label}
                    Icon={page.Icon}
                    selected={selectedExtension?.id == page.id}
                    onClick={() => onToggleExtensionPage(page.id)}
                  />
                ) : (
                  <DevicePageGroup
                    key={page.id}
                    page={page}
                    selectedItem={
                      selectedExtension?.id == page.id
                        ? selectedExtension.item
                        : undefined
                    }
                    onOpen={(item) => onToggleExtensionPage(page.id, item)}
                  />
                ),
              )}
            </>
          )}
        </div>
      </div>

      {/* Full: extension pages as a row of labelled tiles, above Settings
          with a Diagnostics square beside it. Collapsed: squares stacked
          above Settings. */}
      {collapsed ? (
        <div className="flex shrink-0 flex-col items-center gap-2">
          {navPages.map((page) => (
            <NavSquareButton
              key={page.id}
              label={page.label}
              tooltip={page.label}
              Icon={page.Icon}
              selected={selectedExtension?.id == page.id}
              onClick={() => onToggleExtensionPage(page.id)}
            />
          ))}
          <NavSquareButton
            label="Diagnostics"
            tooltip={DIAGNOSTICS_TOOLTIP}
            Icon={Activity}
            selected={diagnosticsSelected}
            onClick={onToggleDiagnostics}
          />
          <SettingsRow
            selected={configSelected}
            canUpdate={canUpdate}
            onClick={onToggleConfig}
            collapsed
          />
        </div>
      ) : (
        <div className="flex shrink-0 flex-col gap-2">
          {navPages.length > 0 && (
            <div className="flex gap-2">
              {navPages.map((page) => (
                <ToolTile
                  key={page.id}
                  label={page.shortLabel ?? page.label}
                  tooltip={page.label}
                  Icon={page.Icon}
                  selected={selectedExtension?.id == page.id}
                  onClick={() => onToggleExtensionPage(page.id)}
                />
              ))}
            </div>
          )}
          <div className="flex items-stretch gap-2">
            <SettingsRow
              selected={configSelected}
              canUpdate={canUpdate}
              onClick={onToggleConfig}
              collapsed={false}
            />
            <DiagnosticsSquare
              selected={diagnosticsSelected}
              onClick={onToggleDiagnostics}
            />
          </div>
        </div>
      )}

      {/* Community links and version: only in the full sidebar. The
          collapsed bar keeps to the core controls; the links are one click
          away by expanding, and the version is also in Settings > About. */}
      {!collapsed && (
        <div className="flex shrink-0 items-center justify-between px-1">
          <div className="flex items-center gap-3">
            <ExternalLogo
              src={VrchatLogo}
              tooltip={TOOLTIP.VrChatGroup}
              className="h-4"
            />
            <ExternalLogo
              src={DiscordLogo}
              tooltip={TOOLTIP.Discord}
              className="h-4"
            />
            <ExternalLogo
              src={GithubLogo}
              tooltip={TOOLTIP.Github}
              className="h-4"
            />
          </div>
          <span className="truncate pl-2 text-xs text-theme-muted">
            {version}
          </span>
        </div>
      )}
    </div>
  );
}

/** A: the app's on/off switch, labelled, with what VibeCheck is doing */
function StatusCard({ collapsed }: { collapsed: boolean }) {
  const { isEnabled, isReconnecting, isScanning, toggleIsEnabled } =
    useCoreEventContext();
  const themeText = useTheme().theme.text;

  const busy = isReconnecting;
  const status = busy
    ? "Reconnecting…"
    : !isEnabled
      ? "Turn on to connect to VRChat"
      : isScanning
        ? `${themeText.scanning} for toys…`
        : "Listening to VRChat";

  const dot = (
    <span className="relative flex h-2.5 w-2.5 shrink-0">
      {isEnabled && !busy && (
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-theme-success opacity-60" />
      )}
      <span
        className={cn(
          "relative inline-flex h-2.5 w-2.5 rounded-full",
          busy
            ? "animate-pulse bg-theme-warning"
            : isEnabled
              ? "bg-theme-success"
              : "bg-theme-danger",
        )}
      />
    </span>
  );

  const toggle = (
    <Switch
      theme="red-green"
      checked={isEnabled}
      disabled={busy}
      onCheckedChange={toggleIsEnabled}
      aria-label={isEnabled ? "Turn VibeCheck off" : "Turn VibeCheck on"}
    />
  );

  const cardClass = cn(
    "flex shrink-0 rounded-2xl border transition-colors duration-300",
    busy ? "cursor-progress" : "cursor-pointer",
    busy
      ? "border-theme-warning/50 bg-theme-warning/10"
      : isEnabled
        ? "border-theme-success/50 bg-theme-success/10 shadow-theme-panel"
        : "border-theme-border bg-theme-surface",
  );

  if (collapsed) {
    // A square power button instead of a switch, so it matches the column
    return (
      <Tooltip
        text={
          busy
            ? status
            : `${isEnabled ? "On" : "Off"}: ${status}. Click to turn ${
                isEnabled ? "off" : "on"
              }.`
        }
        side="right"
      >
        <button
          type="button"
          onClick={toggleIsEnabled}
          disabled={busy}
          aria-busy={busy}
          aria-pressed={isEnabled}
          aria-label={isEnabled ? "Turn VibeCheck off" : "Turn VibeCheck on"}
          className={cn(
            ICON_SQUARE,
            "relative ring-1",
            busy
              ? "cursor-progress bg-theme-warning/15 text-theme-warning ring-theme-warning/50"
              : isEnabled
                ? "bg-theme-success/15 text-theme-success shadow-theme-panel ring-theme-success/50"
                : "bg-theme-danger/10 text-theme-danger ring-theme-danger/40 hover:bg-theme-danger/15",
          )}
        >
          {busy ? (
            <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2.5} />
          ) : (
            <Power className="h-5 w-5" strokeWidth={2.5} />
          )}
          {isEnabled && !busy && (
            <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-theme-success opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-theme-success" />
            </span>
          )}
        </button>
      </Tooltip>
    );
  }

  return (
    <label
      aria-busy={busy}
      className={cn(
        cardClass,
        "items-center justify-between gap-2 px-3 py-2.5 text-left",
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-semibold">
          {dot}
          <span
            className={
              busy
                ? "text-theme-warning"
                : isEnabled
                  ? "text-theme-success"
                  : "text-theme-text"
            }
          >
            {busy ? "Busy" : isEnabled ? "On" : "Off"}
          </span>
        </div>
        <div className="truncate text-xs text-theme-muted">{status}</div>
      </div>
      {toggle}
    </label>
  );
}

/**
 * Panic stop: always in reach. Stops every toy; once stopped it becomes a
 * banner with Resume, since toys stay stopped until resumed on purpose.
 */
function PanicButton({ collapsed }: { collapsed: boolean }) {
  const { isPanicked, panicStop, resumeFromPanic } = useCoreEventContext();

  if (collapsed) {
    return (
      <Tooltip
        text={
          isPanicked
            ? "All toys stopped. Click to resume."
            : `Stop all toys (${PANIC_HOTKEY})`
        }
        side="right"
      >
        <button
          type="button"
          onClick={isPanicked ? resumeFromPanic : panicStop}
          aria-label={isPanicked ? "Resume toys" : "Stop all toys"}
          className={cn(
            ICON_SQUARE,
            "ring-1",
            isPanicked
              ? "animate-pulse bg-theme-danger text-theme-text ring-theme-danger"
              : "bg-theme-danger/10 text-theme-danger ring-theme-danger/40 hover:bg-theme-danger/25",
          )}
        >
          {isPanicked ? (
            <Play className="h-5 w-5" strokeWidth={2.5} />
          ) : (
            <OctagonX className="h-5 w-5" strokeWidth={2.5} />
          )}
        </button>
      </Tooltip>
    );
  }

  if (isPanicked) {
    return (
      <div
        role="alert"
        className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-theme-danger bg-theme-danger/15 px-3 py-2.5 text-left"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-semibold text-theme-danger">
            <OctagonX className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            All toys stopped
          </div>
          <div className="truncate text-xs text-theme-muted">
            They stay stopped until you resume
          </div>
        </div>
        <button
          type="button"
          onClick={resumeFromPanic}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-theme-success/20 px-3 py-1 text-sm font-semibold text-theme-success ring-1 ring-theme-success/50 transition-colors hover:bg-theme-success/30"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={2.5} />
          Resume
        </button>
      </div>
    );
  }

  return (
    <Tooltip text={TOOLTIP.PanicStop.text}>
      <button
        type="button"
        onClick={panicStop}
        className="group flex w-full shrink-0 items-center gap-2 rounded-2xl border border-theme-danger/50 bg-theme-danger/10 px-3 py-2 text-left text-sm text-theme-danger transition-colors hover:bg-theme-danger/20"
      >
        <OctagonX
          className="h-5 w-5 shrink-0 transition-transform group-hover:scale-110"
          strokeWidth={2.5}
        />
        <span className="flex-1 font-semibold">Stop all toys</span>
        <kbd className="rounded-md border border-theme-danger/40 px-1.5 py-0.5 font-mono text-[0.65rem] text-theme-danger/80">
          {PANIC_HOTKEY}
        </kbd>
      </button>
    </Tooltip>
  );
}

/** B: a titled group of toys with a count */
function ToyGroup({
  title,
  toys,
  selectedToyKey,
  onSelectToy,
}: {
  title: string;
  toys: FeVCToy[];
  selectedToyKey: string | null;
  onSelectToy: (toy: FeVCToy) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between px-1 text-[0.7rem] font-semibold uppercase tracking-wider text-theme-muted">
        <span>{title}</span>
        <span>{toys.length}</span>
      </div>
      {toys.map((toy) => (
        <ToyEntry
          key={toyKey(toy)}
          toy={toy}
          selected={toyKey(toy) === selectedToyKey}
          onClick={() => onSelectToy(toy)}
        />
      ))}
    </div>
  );
}

function ToyEntry({
  toy,
  selected,
  onClick,
}: {
  toy: FeVCToy;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "group flex items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm transition-all duration-200 hover:-translate-y-0.5",
        selected
          ? "bg-gradient-to-r from-theme-primary/30 to-theme-secondary/30 ring-2 ring-theme-primary"
          : "bg-theme-raised hover:bg-theme-border",
        toy.toy_connected ? "text-theme-text" : "text-theme-muted",
      )}
    >
      {toy.toy_connected ? (
        <ThemeIcon className="h-4 w-4 shrink-0 text-theme-primary group-hover:animate-wiggle" />
      ) : (
        <Moon className="h-4 w-4 shrink-0 text-theme-muted" />
      )}
      <span className="min-w-0 flex-1 truncate">{toy.toy_name}</span>
      <PowerLabel power={toy.toy_power} />
    </button>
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

/** A row's note at its end, coloured by its tone */
function RowNote({ note, tone }: { note?: string; tone?: NoteTone }) {
  if (!note) return null;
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
 * A device-list page: an optional group title like the toys' (with the
 * number of items), then a card holding the page's row and its items
 */
function DevicePageGroup({
  page,
  selectedItem,
  onOpen,
}: {
  page: ExtensionPage;
  /** undefined: this page isn't open; null: the page itself is */
  selectedItem: string | null | undefined;
  onOpen: (item: string | null) => void;
}) {
  const useItems = page.useItems ?? useNoItems;
  const useStatus = page.useStatus ?? useNoStatus;
  const items = useItems();
  const status = useStatus();
  const ItemIcon = page.ItemIcon ?? page.Icon;
  return (
    <div className="flex flex-col gap-1.5">
      {page.group && (
        <div className="flex items-center justify-between px-1 text-[0.7rem] font-semibold uppercase tracking-wider text-theme-muted">
          <span>{page.group}</span>
          <span>{items.length}</span>
        </div>
      )}
      <div className="flex flex-col gap-1 rounded-2xl border border-theme-border/60 bg-theme-surface p-1">
        <DeviceRow
          selected={selectedItem === null}
          onClick={() => onOpen(null)}
          className="font-semibold"
        >
          <page.Icon className="h-4 w-4 shrink-0 text-theme-primary" />
          <span className="min-w-0 flex-1 truncate">
            {page.group ? (page.shortLabel ?? page.label) : page.label}
          </span>
          <RowNote note={status.note} tone={status.noteTone} />
        </DeviceRow>
        {items.map((item) => (
          <DeviceRow
            key={item.id}
            selected={selectedItem === item.id}
            onClick={() => onOpen(item.id)}
            className="pl-5"
          >
            <ItemIcon className="h-3.5 w-3.5 shrink-0 text-theme-secondary" />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <RowNote note={item.note} tone={item.noteTone} />
          </DeviceRow>
        ))}
      </div>
    </div>
  );
}

/** A row in a device page's card, styled like a toy row */
function DeviceRow({
  selected,
  onClick,
  className,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "group flex items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm text-theme-text transition-all duration-200",
        selected
          ? "bg-gradient-to-r from-theme-primary/30 to-theme-secondary/30 ring-2 ring-theme-primary"
          : "hover:bg-theme-raised",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Collapsed toy: icon button, battery as a coloured dot, details in tooltip */
function ToyIconButton({
  toy,
  selected,
  onClick,
}: {
  toy: FeVCToy;
  selected: boolean;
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

  return (
    <Tooltip text={`${toy.toy_name} · ${powerText}`} side="right">
      <button
        onClick={onClick}
        aria-pressed={selected}
        aria-label={toy.toy_name}
        className={cn(
          ICON_SQUARE,
          "group relative",
          selected
            ? "bg-gradient-to-br from-theme-primary/30 to-theme-secondary/30 ring-2 ring-theme-primary"
            : "bg-theme-raised hover:bg-theme-border",
        )}
      >
        {toy.toy_connected ? (
          <ThemeIcon className="h-5 w-5 text-theme-primary group-hover:animate-wiggle" />
        ) : (
          <Moon className="h-5 w-5 text-theme-muted" />
        )}
        {battery !== null && (
          <span
            className="absolute bottom-1 right-1 h-2 w-2 rounded-full ring-2 ring-theme-raised"
            style={{
              background: mix(colors.danger, colors.success, battery),
            }}
          />
        )}
      </button>
    </Tooltip>
  );
}

/** Battery percentage (coloured like the battery icon) or a short state */
function PowerLabel({ power }: { power: ToyPower }) {
  const { colors } = useTheme().theme;
  if (power === "Offline") {
    return <span className="shrink-0 text-xs text-theme-muted">offline</span>;
  }
  if (power === "Pending") {
    return <span className="shrink-0 text-xs text-theme-muted">…</span>;
  }
  if (power === "NoBattery") {
    return <Plug className="h-3.5 w-3.5 shrink-0 text-theme-muted" />;
  }
  return (
    <span
      className="shrink-0 text-xs tabular-nums"
      style={{ color: mix(colors.danger, colors.success, power.Battery) }}
    >
      {Math.round(power.Battery * 100)}%
    </span>
  );
}

function EmptyToyList() {
  const themeText = useTheme().theme.text;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-2 py-6 text-center">
      <ThemeIcon className="h-6 w-6 text-theme-muted" />
      <div className="text-sm text-theme-text">No toys yet</div>
      <div className="text-xs text-theme-muted">
        Use &ldquo;{themeText.scanButton}&rdquo; above to find some
      </div>
    </div>
  );
}

/**
 * C: scan button with a bar that empties over the scan's length, or pulses
 * when scanning until stopped
 */
function ToyListHeader({ collapsed }: { collapsed: boolean }) {
  const { isScanning, toggleScan, config } = useCoreEventContext();
  const scanSeconds = config?.scan_length ?? 30;
  const themeText = useTheme().theme.text;

  const progress = (
    <div
      className={cn(
        "h-1 overflow-hidden rounded-full bg-theme-border/50",
        collapsed ? "mt-1.5 w-11" : "mt-2 w-full",
      )}
    >
      {/* Mounted only while scanning, so the animation restarts each scan */}
      {isScanning &&
        (scanSeconds > 0 ? (
          <div
            className="h-full animate-scan-progress rounded-full bg-theme-primary"
            style={{ animationDuration: `${scanSeconds}s` }}
          />
        ) : (
          <div className="h-full w-full animate-pulse rounded-full bg-theme-primary" />
        ))}
    </div>
  );

  if (collapsed) {
    return (
      <div className="flex shrink-0 flex-col items-center px-2 pt-2">
        <Tooltip
          text={isScanning ? `${themeText.scanning}…` : themeText.scanButton}
          side="right"
        >
          <Button
            onClick={toggleScan}
            aria-label={isScanning ? "Stop scanning" : themeText.scanButton}
            className={cn(ICON_SQUARE, "m-0 px-0 py-0")}
          >
            <Search className={cn("h-5 w-5", isScanning && "animate-pulse")} />
          </Button>
        </Tooltip>
        {progress}
      </div>
    );
  }

  return (
    <div className="shrink-0 px-3 pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-theme-text">Toys</span>
        <Tooltip
          text={isScanning ? "Stop scanning" : "Search for Bluetooth toys"}
        >
          <Button
            onClick={toggleScan}
            className="m-0 flex min-w-0 items-center gap-1.5 px-3 py-0.5 text-sm"
          >
            {isScanning ? (
              <>
                <span className="truncate">{themeText.scanning}</span>
                <Loading />
              </>
            ) : (
              <>
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{themeText.scanButton}</span>
              </>
            )}
          </Button>
        </Tooltip>
      </div>
      {progress}
    </div>
  );
}

const DIAGNOSTICS_TOOLTIP = "Diagnostics: live values from VRChat";

type ToolButtonProps = {
  label: string;
  tooltip: string;
  Icon: ComponentType<{ className?: string }>;
  selected: boolean;
  onClick: () => void;
};

/** A tool in the collapsed bar: Diagnostics or an extension's page */
function NavSquareButton({
  label,
  tooltip,
  Icon,
  selected,
  onClick,
}: ToolButtonProps) {
  return (
    <Tooltip text={tooltip} side="right">
      <button
        onClick={onClick}
        aria-pressed={selected}
        aria-label={label}
        className={cn(
          ICON_SQUARE,
          "group",
          selected
            ? "bg-gradient-to-br from-theme-primary/30 to-theme-secondary/30 ring-2 ring-theme-primary"
            : "bg-theme-raised hover:bg-theme-border",
        )}
      >
        <Icon
          className={cn(
            "h-5 w-5",
            selected ? "text-theme-primary" : "text-theme-secondary",
          )}
        />
      </button>
    </Tooltip>
  );
}

/** Diagnostics in the full sidebar: a square beside Settings */
function DiagnosticsSquare({
  selected,
  onClick,
}: {
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip text={DIAGNOSTICS_TOOLTIP} side="top">
      <button
        onClick={onClick}
        aria-pressed={selected}
        aria-label="Diagnostics"
        className={cn(
          "group flex w-11 shrink-0 items-center justify-center rounded-2xl border transition-all duration-200",
          selected
            ? "border-theme-primary bg-gradient-to-r from-theme-primary/25 to-theme-secondary/25"
            : "border-theme-border/60 bg-theme-surface hover:border-theme-secondary",
        )}
      >
        <Activity
          className={cn(
            "h-5 w-5",
            selected ? "text-theme-primary" : "text-theme-secondary",
          )}
        />
      </button>
    </Tooltip>
  );
}

/** A tool in the full sidebar's tools row: an icon over a short label; the
 * tiles share the row's width equally */
function ToolTile({
  label,
  tooltip,
  Icon,
  selected,
  onClick,
}: ToolButtonProps) {
  return (
    <Tooltip text={tooltip} side="top">
      <button
        onClick={onClick}
        aria-pressed={selected}
        aria-label={label}
        className={cn(
          "group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl border px-1 py-2 transition-all duration-200",
          selected
            ? "border-theme-primary bg-gradient-to-r from-theme-primary/25 to-theme-secondary/25"
            : "border-theme-border/60 bg-theme-surface hover:border-theme-secondary",
        )}
      >
        <Icon
          className={cn(
            "h-5 w-5 shrink-0",
            selected ? "text-theme-primary" : "text-theme-secondary",
          )}
        />
        <span
          className={cn(
            "w-full truncate text-center text-xs",
            selected ? "text-theme-text" : "text-theme-muted",
          )}
        >
          {label}
        </span>
      </button>
    </Tooltip>
  );
}

/** D: Settings as a labelled navigation row (an icon button when collapsed) */
function SettingsRow({
  selected,
  canUpdate,
  onClick,
  collapsed,
}: {
  selected: boolean;
  canUpdate: boolean;
  onClick: () => void;
  collapsed: boolean;
}) {
  const rowClass = cn(
    "group flex shrink-0 items-center rounded-2xl border text-sm transition-all duration-200",
    selected
      ? "border-theme-primary bg-gradient-to-r from-theme-primary/25 to-theme-secondary/25 text-theme-text"
      : "border-theme-border/60 bg-theme-surface text-theme-text hover:border-theme-secondary",
  );
  const gear = (
    <Settings
      className={cn(
        "h-5 w-5 shrink-0 transition-transform duration-300",
        selected
          ? "rotate-45 text-theme-primary"
          : "text-theme-secondary group-hover:rotate-45",
      )}
    />
  );

  if (collapsed) {
    return (
      <Tooltip
        text={canUpdate ? "Settings · update available" : "Settings"}
        side="right"
      >
        <button
          onClick={onClick}
          aria-pressed={selected}
          aria-label="Settings"
          // Same square and states as a collapsed toy button
          className={cn(
            ICON_SQUARE,
            "group relative",
            selected
              ? "bg-gradient-to-br from-theme-primary/30 to-theme-secondary/30 ring-2 ring-theme-primary"
              : "bg-theme-raised hover:bg-theme-border",
          )}
        >
          {gear}
          {canUpdate && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-theme-success ring-2 ring-theme-raised" />
          )}
        </button>
      </Tooltip>
    );
  }

  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={cn(rowClass, "min-w-0 flex-1 gap-2 px-3 py-2 text-left")}
    >
      {gear}
      <span className="flex-1 font-semibold">Settings</span>
      {canUpdate && (
        <span className="flex items-center gap-1 rounded-full bg-theme-success/15 px-2 py-0.5 text-[0.7rem] font-semibold text-theme-success">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-theme-success" />
          Update
        </span>
      )}
    </button>
  );
}
