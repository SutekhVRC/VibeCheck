import { tipAttrs } from "@/components/HoverTips";
import { ToySettingsIcon } from "@/components/icons";
import { LIGHT, SettingsSection } from "@/components/SettingsPage";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useCoreEventContext } from "@/context/CoreEvents";
import { motorId, useLiveValues } from "@/hooks/useLiveValues";
import { copyText } from "@/lib/clipboard";
import { errorText } from "@/lib/errors";
import { mix } from "@/theme/color";
import ThemeIcon from "@/theme/ThemeIcon";
import { useTheme } from "@/theme/ThemeProvider";
import type { FeToyEvent } from "@bindings/FeToyEvent";
import { FeVCToy } from "@bindings/FeVCToy";
import { FeVCToyFeature } from "@bindings/FeVCToyFeature";
import { ToyPower } from "@bindings/ToyPower";
import { listen } from "@tauri-apps/api/event";
import {
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Copy,
  Hourglass,
  MoreHorizontal,
  Plug,
  Trash2,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LISTEN, OSC } from "../data/constants";
import { appExtensions } from "../extensions";
import { cn } from "../lib/utils";
import FeatureForm from "./FeatureForm";
import { featureIcons, featureLabel } from "./featureMeta";
import FeatureTest from "./FeatureTest";
import ToySettings from "./ToySettings";

/*
 * A toy's page. The title bar: the toy's icon with its connection light,
 * its name, battery and (in apps built on VibeCheck) which settings it
 * uses; on the right, Test, Toy settings, and the rare actions behind ⋯.
 * Under it the motors as tabs, each with its on/off light, its parameter
 * count and a line showing its level live. Then the selected motor's
 * settings as rows, like Settings.
 */

/** How long Delete waits for the confirming second click */
const CONFIRM_TIMEOUT_MS = 4000;

export default function Toy({
  toy,
  onRemove,
}: {
  toy: FeVCToy;
  onRemove: (toy: FeVCToy) => Promise<void>;
}) {
  const [selectedFeatureIndex, setSelectedFeatureIndex] = useState(0);
  const ToyHeaderSlot = appExtensions.ToyHeader;
  const live = useLiveValues();
  // The forms keep their own copy of the settings while open: when the
  // backend loads them again (e.g. after an avatar change), start the forms
  // over with the new ones
  const [reloads, setReloads] = useState(0);
  useEffect(() => {
    const unlisten = listen<FeToyEvent>(LISTEN.TOY_EVENT, (event) => {
      if (event.payload.kind === "Reloaded") setReloads((n) => n + 1);
    });
    return () => {
      unlisten.then((u) => u());
    };
  }, []);

  const { config } = useCoreEventContext();
  // The Settings "advanced" switches decide what starts open
  const [toySettingsOpen, setToySettingsOpen] = useState(
    () => config?.show_toy_advanced ?? false,
  );
  const [advancedOpen, setAdvancedOpen] = useState(
    () => config?.show_feature_advanced ?? false,
  );

  const clampedIndex =
    toy.features.length === 0
      ? 0
      : Math.min(selectedFeatureIndex, toy.features.length - 1);

  useEffect(() => {
    // The toy can go offline and come back different
    if (selectedFeatureIndex >= toy.features.length) setSelectedFeatureIndex(0);
  }, [toy, selectedFeatureIndex]);

  function toyFeatureKey(t: FeVCToy, f: FeVCToyFeature) {
    return `${t.toy_name} ${t.sub_id} ${f.feature_type} ${f.feature_index}`;
  }

  const shortName = toy.toy_name.replace(/^Lovense /, "");
  // Where the selected motor's on switch goes, at the end of the tabs (the
  // form puts it there, as it keeps the motor's settings)
  const [switchSlot, setSwitchSlot] = useState<HTMLDivElement | null>(null);
  const selected = toy.features[clampedIndex];

  return (
    <div className="flex h-full w-full min-w-0 flex-col text-left text-sm">
      <div className="flex shrink-0 items-center gap-3 pb-3">
        <div
          className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-theme-primary/15 text-theme-primary"
          {...tipAttrs(toy.toy_connected ? "Connected" : "Offline")}
        >
          <ThemeIcon className="h-5 w-5" />
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-theme-surface",
              LIGHT[toy.toy_connected ? "ok" : "off"],
              toy.toy_connected && "status-light-live",
            )}
          />
        </div>
        <h1
          className="min-w-0 truncate text-xl font-bold text-theme-text"
          {...(shortName !== toy.toy_name ? tipAttrs(toy.toy_name) : {})}
        >
          {shortName}
        </h1>
        <Battery power={toy.toy_power} />
        {ToyHeaderSlot && <ToyHeaderSlot toy={toy} />}
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {selected && (
            <FeatureTest
              toy={toy}
              feature={selected}
              label={featureLabel(toy.features, clampedIndex)}
            />
          )}
          <IconButton
            tip="Toy settings"
            hint="OSC data, anatomy, update rate"
            pressed={toySettingsOpen}
            onClick={() => setToySettingsOpen((o) => !o)}
          >
            <ToySettingsIcon className="h-4 w-4" />
          </IconButton>
          <MoreMenu key={toy.toy_name} toy={toy} onRemove={onRemove} />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3 border-b border-theme-border/60">
        <div
          role="tablist"
          aria-label="Motors"
          className="no-scrollbar flex min-w-0 flex-1 select-none gap-1 overflow-x-auto overflow-y-hidden"
        >
          {toy.features.map((feature, i) => (
            <FeatureTab
              key={toyFeatureKey(toy, feature)}
              feature={feature}
              label={featureLabel(toy.features, i)}
              level={live.motors.get(motorId(toy, feature))}
              selected={i == clampedIndex}
              onClick={() => setSelectedFeatureIndex(i)}
            />
          ))}
        </div>
        <div ref={setSwitchSlot} className="flex shrink-0 items-center pr-4" />
      </div>

      <div className="scrollbar min-h-0 flex-1 overflow-y-auto pr-4">
        {/* Up a pixel: the scroller's top edge hides the first line */}
        <div className="-mt-px pl-2.5">
          {toySettingsOpen && (
            <SettingsSection
              id="toy"
              title="Toy settings"
              Icon={ToySettingsIcon}
              body={<ToySettings toy={toy} key={reloads} />}
            />
          )}
          {selected ? (
            <FeatureForm
              toy={toy}
              selectedIndex={clampedIndex}
              live={live}
              switchSlot={switchSlot}
              advancedOpen={advancedOpen}
              onAdvancedOpenChange={setAdvancedOpen}
              key={`${toyFeatureKey(toy, selected)} ${reloads}`}
            />
          ) : (
            <div className="py-10 text-center text-theme-muted">
              This toy has no motors VibeCheck can drive.
            </div>
          )}
          <div className="h-6" />
        </div>
      </div>
    </div>
  );
}

/** A square icon button for the title bar, with its tip */
function IconButton({
  tip,
  hint,
  pressed,
  danger,
  onClick,
  children,
}: {
  tip: string;
  hint?: string;
  pressed?: boolean;
  danger?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={tip}
      aria-pressed={pressed}
      {...tipAttrs(tip, { hint })}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-md border transition-colors",
        pressed
          ? "border-theme-primary/60 bg-theme-primary/15 text-theme-primary"
          : danger
            ? "border-transparent text-theme-danger hover:bg-theme-danger/10"
            : "border-transparent text-theme-muted hover:border-theme-border hover:bg-theme-raised hover:text-theme-text",
      )}
    >
      {children}
    </button>
  );
}

/** The battery as an icon, its colour going from green to red as it drains */
function Battery({ power }: { power: ToyPower }) {
  const { colors } = useTheme().theme;
  let tip: string;
  let Icon = Plug;
  let color: string | undefined;
  if (power === "NoBattery") {
    tip = "No battery";
  } else if (power === "Offline") {
    tip = "Offline";
    Icon = WifiOff;
  } else if (power === "Pending") {
    tip = "Reading the battery…";
    Icon = Hourglass;
  } else {
    const b = power.Battery;
    tip = `Battery ${Math.round(b * 100)}%`;
    color = mix(colors.danger, colors.success, b);
    Icon =
      b <= 0.1
        ? BatteryWarning
        : b <= 0.4
          ? BatteryLow
          : b <= 0.7
            ? BatteryMedium
            : BatteryFull;
  }
  return (
    <span
      className="shrink-0 text-theme-muted"
      style={color ? { color } : undefined}
      aria-label={tip}
      {...tipAttrs(tip)}
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}

/**
 * The rare actions: copy the toy's OSC battery address, and (while it's
 * offline) delete it, with a second click to confirm.
 */
function MoreMenu({
  toy,
  onRemove,
}: {
  toy: FeVCToy;
  onRemove: (toy: FeVCToy) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), CONFIRM_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [confirming]);

  const address = `${OSC.DATA_PREFIX}${toy.toy_name.replaceAll(" ", "_").toLowerCase()}/${toy.sub_id}/battery`;

  async function copy() {
    setOpen(false);
    try {
      await copyText(address);
      toast.info(`Copied to clipboard\n${address}`);
    } catch (e) {
      toast.error(`Could not copy to clipboard!\n${errorText(e)}`);
    }
  }

  async function remove() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setRemoving(true);
    await onRemove(toy);
    setRemoving(false);
    setOpen(false);
  }

  const item =
    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setConfirming(false);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="More"
          {...(open ? {} : tipAttrs("More"))}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-md border border-transparent text-theme-muted transition-colors hover:border-theme-border hover:bg-theme-raised hover:text-theme-text",
            open && "border-theme-border bg-theme-raised text-theme-text",
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-60 rounded-[10px] border-theme-border bg-theme-raised p-1 text-[13px] text-theme-text shadow-theme-pop"
      >
        <button
          type="button"
          onClick={copy}
          className={cn(item, "hover:bg-theme-surface")}
          {...tipAttrs(address)}
        >
          <Copy className="h-4 w-4 text-theme-muted" />
          Copy its OSC battery address
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={toy.toy_connected || removing}
          className={cn(
            item,
            "text-theme-danger hover:bg-theme-danger/10",
            confirming && "bg-theme-danger/15",
          )}
          {...tipAttrs(
            toy.toy_connected
              ? "Only offline toys can be deleted"
              : "Forget this toy and delete its saved settings. It comes back with default settings if it connects again.",
          )}
        >
          <Trash2 className="h-4 w-4" />
          {confirming ? "Click again to delete" : "Delete toy"}
        </button>
      </PopoverContent>
    </Popover>
  );
}

/** A motor's tab: its icon with an on/off light, a count, and its level */
function FeatureTab({
  feature,
  label,
  level,
  selected,
  onClick,
}: {
  feature: FeVCToyFeature;
  label: string;
  /** What the motor was really sent, 0 to 1, while VibeCheck runs */
  level: number | undefined;
  selected: boolean;
  onClick: () => void;
}) {
  const Icon = featureIcons[feature.feature_type];
  const params = feature.osc_parameters.length;
  const on = feature.feature_enabled;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      {...tipAttrs(
        `${on ? "On" : "Off"}, ${params} ${params === 1 ? "parameter" : "parameters"}${
          level !== undefined ? `, at ${Math.round(level * 100)}%` : ""
        }`,
        { title: label },
      )}
      className={cn(
        "relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-2.5 pt-2 text-[13px] transition-colors",
        selected ? "text-theme-text" : "text-theme-muted hover:text-theme-text",
      )}
    >
      <span className="relative">
        <Icon
          className={cn("h-4 w-4", selected && on && "text-theme-primary")}
        />
        <span
          className={cn(
            "absolute -bottom-0.5 -right-1 h-[7px] w-[7px] rounded-full ring-2 ring-theme-surface",
            LIGHT[on ? "ok" : "off"],
          )}
        />
      </span>
      {label}
      <span className="grid h-4 min-w-4 place-items-center rounded-full bg-theme-raised px-1 text-[10px] font-semibold tabular-nums text-theme-muted">
        {params}
      </span>
      {/* Its level, live */}
      <span className="absolute inset-x-3 bottom-[5px] h-[2px] overflow-hidden rounded-full bg-theme-border/40">
        <span
          className="block h-full rounded-full bg-theme-primary transition-[width] duration-100"
          style={{ width: `${(level ?? 0) * 100}%` }}
        />
      </span>
      <span
        className={cn(
          "absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-theme-primary transition-opacity",
          selected ? "opacity-100" : "opacity-0",
        )}
      />
    </button>
  );
}
