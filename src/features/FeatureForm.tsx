import AvatarStatus from "@/components/AvatarStatus";
import { NumberStepper, RangeSlider, Segments } from "@/components/Controls";
import { tipAttrs } from "@/components/HoverTips";
import {
  ConstantLevelIcon,
  FlipInputIcon,
  IdleSpeedIcon,
  InputFilterIcon,
  LinearSpeedIcon,
  ParametersIcon,
  ProcessorIcon,
  RangeIcon,
  RateSensitivityIcon,
  RateWindDownIcon,
  SmoothingIcon,
  ToysIcon,
} from "@/components/icons";
import { SettingsRow, SettingsSection } from "@/components/SettingsPage";
import SetupWarning from "@/components/SetupWarning";
import { FreeTextOptions } from "@/components/ui/FreeTextOptions";
import { useAvatarCatalog, useFeatureCheck } from "@/context/AvatarCatalog";
import { useCoreEventContext } from "@/context/CoreEvents";
import { ProcessingModes } from "@/data/stringArrayTypes";
import type { LiveValues } from "@/hooks/useLiveValues";
import { Select } from "@/layout/Select";
import Switch from "@/layout/Switch";
import { cn } from "@/lib/utils";
import type { FeFeatureCheck } from "@bindings/FeFeatureCheck";
import { FeLevelTweaks } from "@bindings/FeLevelTweaks";
import { FeProcessingMode } from "@bindings/FeProcessingMode";
import { FeVCToy } from "@bindings/FeVCToy";
import type { FeVCToyFeature } from "@bindings/FeVCToyFeature";
import { DebouncedFunc, debounce } from "lodash";
import { Check, ChevronRight, Info, Plus, X } from "lucide-react";
import {
  Dispatch,
  SetStateAction,
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { OSC, TOOLTIP } from "../data/constants";
import { appExtensions, type FeatureSlotProps } from "../extensions";
import { handleFeatureAlter as handleToyFeatureAlter } from "../hooks/useToys";
import ParameterField, { isPlaceholder, parameterName } from "./ParameterField";

type FeatureFormContextProps = {
  feature: FeVCToyFeature;
  setToyFeature: Dispatch<SetStateAction<FeVCToyFeature>>;
  debouncedAlter: DebouncedFunc<(f: FeVCToyFeature) => void>;
  handleFeatureAlter: (f: FeVCToyFeature) => void;
  handleBool: (checked: boolean, name: keyof FeVCToyFeature) => void;
  handleLevels: (key: keyof FeLevelTweaks, value: number) => void;
  commitLevels: (levels: Partial<FeLevelTweaks>) => void;
  /** What the settings miss on the current avatar; null while unknown */
  check: FeFeatureCheck | null;
  live: LiveValues;
};

const FeatureFormContext = createContext<FeatureFormContextProps>({
  feature: {} as FeVCToyFeature,
  setToyFeature: () => null,
  debouncedAlter: debounce(() => null, 1000),
  handleFeatureAlter: () => null,
  handleBool: () => null,
  handleLevels: () => null,
  commitLevels: () => null,
  check: null,
  live: { params: new Map(), motors: new Map() },
});

const useFeatureFormContext = () => {
  const context = useContext(FeatureFormContext);
  if (!context) {
    throw new Error("useFeatureFormContext not within context provider");
  }
  return context;
};

type ToyFeatureFormProps = {
  toy: FeVCToy;
  selectedIndex: number;
  /** Live parameter values and motor levels */
  live: LiveValues;
  /** Where its on switch goes (the end of the toy page's motor tabs) */
  switchSlot: HTMLElement | null;
  /** Whether the advanced rows are shown (kept by the toy page) */
  advancedOpen: boolean;
  onAdvancedOpenChange: (open: boolean) => void;
};

export default function FeatureForm({
  toy,
  selectedIndex,
  live,
  switchSlot,
  advancedOpen,
  onAdvancedOpenChange,
}: ToyFeatureFormProps) {
  const [feature, setToyFeature] = useState(
    toy.features[selectedIndex] ?? toy.features[0],
  );

  // Only need debounce for input fields, levels work with onValueCommit
  // Fast debounce because otherwise we'd have to merge with other updates
  const debouncedAlter = useCallback(
    debounce((f) => handleFeatureAlter(f), 100),
    [],
  );

  function handleFeatureAlter(feature: FeVCToyFeature) {
    handleToyFeatureAlter(toy, feature);
  }

  function handleBool(checked: boolean, name: keyof FeVCToyFeature) {
    setToyFeature((f) => {
      const newF = { ...f, [name]: checked } as FeVCToyFeature;
      handleFeatureAlter(newF);
      return newF;
    });
  }

  function handleLevels(key: keyof FeLevelTweaks, value: number) {
    setToyFeature((feature) => {
      return {
        ...feature,
        feature_levels: { ...feature.feature_levels, [key]: value },
      };
    });
  }

  // Set levels and send them to the backend in one go (used by typed values)
  function commitLevels(newLevels: Partial<FeLevelTweaks>) {
    setToyFeature((f) => {
      const newF = {
        ...f,
        feature_levels: { ...f.feature_levels, ...newLevels },
      };
      handleFeatureAlter(newF);
      return newF;
    });
  }

  const tweakSliders = feature.osc_parameters.reduce(
    (seenModes, oscParam) => {
      seenModes.add(oscParam.processing_mode);
      return seenModes;
    },
    new Set<string>([feature.penetration_system.pen_system_processing_mode]),
  );

  const check = useFeatureCheck(feature);

  return (
    <FeatureFormContext.Provider
      value={{
        feature,
        setToyFeature,
        debouncedAlter,
        handleFeatureAlter,
        handleBool,
        handleLevels,
        commitLevels,
        check,
        live,
      }}
    >
      {switchSlot &&
        createPortal(
          <label
            className="flex cursor-pointer items-center gap-2 text-[13px] text-theme-muted"
            {...tipAttrs(
              feature.feature_enabled
                ? "On: this motor follows its settings"
                : "Off: this motor stays still",
            )}
          >
            <span
              className={
                feature.feature_enabled ? "text-theme-text" : undefined
              }
            >
              {feature.feature_enabled ? "On" : "Off"}
            </span>
            <Switch
              size="small"
              aria-label="Motor on"
              checked={feature.feature_enabled}
              onCheckedChange={(checked) =>
                handleBool(checked, "feature_enabled")
              }
            />
          </label>,
          switchSlot,
        )}
      <SettingsSection
        id="input"
        title="Input"
        Icon={ParametersIcon}
        aside={<AvatarStatus />}
        body={
          <>
            <Parameters />
            <InputProcessor />
            <InputFilter />
          </>
        }
      />
      <SettingsSection
        id="output"
        title="Output"
        Icon={ToysIcon}
        body={
          <>
            <Range />
            {feature.feature_type == "Linear" && <Linear />}
            <button
              type="button"
              onClick={() => onAdvancedOpenChange(!advancedOpen)}
              aria-expanded={advancedOpen}
              className="group -mx-2.5 flex w-[calc(100%+1.25rem)] items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-theme-muted transition-colors hover:text-theme-text"
            >
              <ChevronRight
                className={cn(
                  "h-4 w-4 transition-transform duration-200",
                  advancedOpen && "rotate-90",
                )}
              />
              More
              {!advancedOpen && (
                <span className="truncate text-xs text-theme-muted/70">
                  idle speed, flip input, smoothing
                </span>
              )}
            </button>
            {advancedOpen && (
              <>
                <Idle />
                <FlipInput />
                {tweakSliders.has("Smooth") && <Smooth />}
                {tweakSliders.has("Rate") && <Rate />}
                {tweakSliders.has("Constant") && <Constant />}
              </>
            )}
          </>
        }
      />
    </FeatureFormContext.Provider>
  );
}

/** Marks a level setting while the input is flipped */
function FlippedMarker({ flipped }: { flipped: boolean }) {
  if (!flipped) return null;
  return (
    <span
      className="text-theme-muted"
      {...tipAttrs("Input is flipped")}
      aria-label="Input is flipped"
    >
      <FlipInputIcon className="h-3.5 w-3.5" />
    </span>
  );
}

/** What an extension's slot in this form is given (FeatureFormSlots) */
function useSlotProps(): FeatureSlotProps {
  const { feature, setToyFeature, handleFeatureAlter, check } =
    useFeatureFormContext();
  function setPenetration(
    update: Partial<FeVCToyFeature["penetration_system"]>,
  ) {
    setToyFeature((f) => {
      const newF: FeVCToyFeature = {
        ...f,
        penetration_system: { ...f.penetration_system, ...update },
      };
      handleFeatureAlter(newF);
      return newF;
    });
  }
  return {
    feature,
    check,
    setSystem: (system) => setPenetration({ pen_system_type: system }),
    setInputFilter: (tags) => setPenetration({ pen_system_input_filter: tags }),
  };
}

/** The enable switches newer SPS avatars have (src-tauri osc/sps_switch.rs) */
const SPS_SWITCHES = ["OGB/Enabled", "OGB_ENABLED"];

/**
 * While VibeCheck is on and this feature uses SPS, VibeCheck keeps the
 * avatar's SPS haptics switch on (newer SPS avatars send nothing without
 * it). Says so when the current avatar has one, naming it.
 */
function SpsSwitchNote({ feature }: { feature: FeVCToyFeature }) {
  const { isEnabled } = useCoreEventContext();
  const { catalog } = useAvatarCatalog();
  if (
    !isEnabled ||
    !feature.feature_enabled ||
    feature.penetration_system.pen_system_type !== "Sps" ||
    catalog.status !== "Ready"
  )
    return null;
  const on = SPS_SWITCHES.filter((name) =>
    catalog.parameters.some((p) => p.address === `/avatar/parameters/${name}`),
  );
  if (on.length === 0) return null;
  return (
    <div className="mt-1.5 flex items-start gap-1.5 text-xs text-theme-muted">
      <Check className="mt-px h-3.5 w-3.5 shrink-0 text-theme-success" />
      <span>
        This avatar&apos;s SPS haptics are on: VibeCheck keeps{" "}
        {on.map((name, i) => (
          <span key={name}>
            {i > 0 && " and "}
            <code>{name}</code>
          </span>
        ))}{" "}
        on while it&apos;s listening.
      </span>
    </div>
  );
}

function InputProcessor() {
  const { feature, setToyFeature, handleFeatureAlter, check } =
    useFeatureFormContext();
  const slotProps = useSlotProps();
  const ProcessorSlot = appExtensions.featureForm?.Processor;

  function handleInputProcessor<
    K extends "pen_system_type" | "pen_system_processing_mode",
  >(key: K, value: FeVCToyFeature["penetration_system"][K]) {
    setToyFeature((f) => {
      const newF = {
        ...f,
        penetration_system: {
          ...f.penetration_system,
          [key]: value,
        },
      };
      handleFeatureAlter(newF);
      return newF;
    });
  }

  const system = feature.penetration_system.pen_system_type;
  return (
    <>
      <SettingsRow
        icon={ProcessorIcon}
        label="Processor"
        tip={TOOLTIP.InputProcessor}
        keywords="sps tps penetration"
        below={
          <>
            {check?.system_missing === "Sps" && (
              <SetupWarning className="mb-1.5">
                Your current avatar has no SPS zones, so this processor
                won&apos;t react. Choose the system your avatar uses.
              </SetupWarning>
            )}
            {check?.system_missing === "Tps" && (
              <SetupWarning className="mb-1.5">
                Your current avatar has no TPS parameters, so this processor
                won&apos;t react. Choose the system your avatar uses.
              </SetupWarning>
            )}
            <SpsSwitchNote feature={feature} />
            {ProcessorSlot && <ProcessorSlot {...slotProps} />}
          </>
        }
      >
        <Segments
          label="Processor"
          value={system}
          onChange={(v) => handleInputProcessor("pen_system_type", v)}
          options={[
            { value: "None", label: "None", tip: "No processor" },
            { value: "Sps", label: "SPS", tip: "SPS (VRCFury)" },
            { value: "Tps", label: "TPS", tip: "TPS (Dynamic Penetration)" },
          ]}
        />
      </SettingsRow>
      {system !== "None" && (
        <SettingsRow
          icon={SmoothingIcon}
          label="Processor mode"
          tip="How the processor's value becomes a level, as for a parameter."
        >
          <Select
            name="pen_system_processing_mode"
            className="w-auto min-w-[7.5rem]"
            value={feature.penetration_system.pen_system_processing_mode}
            onValueChange={(v) =>
              handleInputProcessor("pen_system_processing_mode", v)
            }
            options={ProcessingModes}
          />
        </SettingsRow>
      )}
    </>
  );
}

function Parameters() {
  const {
    feature,
    setToyFeature,
    handleFeatureAlter,
    debouncedAlter,
    check,
    live,
  } = useFeatureFormContext();
  const { catalog } = useAvatarCatalog();
  // The row whose name is being changed
  const [renaming, setRenaming] = useState<number | null>(null);
  // Warnings wait until the field is left, so typing isn't nagged
  const [editingRow, setEditingRow] = useState<number | null>(null);

  function removeParam(parameter: string) {
    setToyFeature((f) => {
      const newF = {
        ...f,
        osc_parameters: f.osc_parameters.filter(
          (param) => param.parameter != parameter,
        ),
      };
      handleFeatureAlter(newF);
      return newF;
    });
  }

  // The parameter being added, typed so far (just the name)
  const [draft, setDraft] = useState("");

  /** Adds a parameter, picked or typed, unless it's there already */
  function addParam(address: string) {
    if (!parameterName(address).trim()) return;
    if (feature.osc_parameters.some((p) => p.parameter === address)) {
      toast.error(`${parameterName(address)} is already added`);
      return;
    }
    setToyFeature((f) => {
      const newF = {
        ...f,
        osc_parameters: [
          ...f.osc_parameters,
          { parameter: address, processing_mode: "Raw" as const },
        ],
      };
      handleFeatureAlter(newF);
      return newF;
    });
    setDraft("");
  }

  /** Sets a parameter's address; picks apply at once, typing is debounced */
  function setParam(address: string, paramIndex: number, typed: boolean) {
    setToyFeature((f) => {
      const newParams = [...f.osc_parameters];
      newParams[paramIndex] = { ...newParams[paramIndex], parameter: address };
      const newF = { ...f, osc_parameters: newParams };
      if (typed) debouncedAlter(newF);
      else handleFeatureAlter(newF);
      return newF;
    });
  }

  function handleOscParamMode(mode: FeProcessingMode, paramIndex: number) {
    setToyFeature((f) => {
      const newParams = [...f.osc_parameters];
      newParams[paramIndex] = {
        ...newParams[paramIndex],
        processing_mode: mode,
      };
      const newF = {
        ...f,
        osc_parameters: newParams,
      };
      handleFeatureAlter(newF);
      return newF;
    });
  }

  function normalizeOscParameter(p: string) {
    return `${OSC.PARAM_PREFIX}${p.replaceAll(" ", "_")}`;
  }

  /** The hint or warning under a parameter row, if it needs one */
  function rowNote(address: string, paramIndex: number) {
    if (editingRow === paramIndex) return null;
    const missing = check?.missing.find((m) => m.address === address);
    if (missing && isPlaceholder(address)) {
      return catalog.status === "Ready" ? (
        <div className="mt-1.5 text-xs text-theme-muted">
          Pick one of your avatar&apos;s parameters, or type its name.
        </div>
      ) : null;
    }
    if (missing) {
      return (
        <SetupWarning>
          Your current avatar has no parameter named{" "}
          <code>{parameterName(address)}</code>.
          {missing.suggestion && (
            <>
              {" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-theme-text"
                onClick={() =>
                  setParam(missing.suggestion as string, paramIndex, false)
                }
              >
                Use <code>{parameterName(missing.suggestion)}</code>
              </button>
            </>
          )}
        </SetupWarning>
      );
    }
    if (check?.unusable.some((u) => u.address === address)) {
      return (
        <SetupWarning>
          <code>{parameterName(address)}</code> is a whole-number (int)
          parameter. VibeCheck can only use float and bool parameters.
        </SetupWarning>
      );
    }
    const param = catalog.parameters.find((p) => p.address === address);
    if (param?.group === "VrcFury") {
      return (
        <div className="mt-1.5 flex items-start gap-1.5 text-xs text-theme-muted">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>
            Made by VRCFury: this name can change when the avatar is rebuilt. If
            the toy stops reacting after you update the avatar, pick it again.
          </span>
        </div>
      );
    }
    return null;
  }

  return (
    <SettingsRow
      icon={ParametersIcon}
      label="Parameters"
      tip="Your avatar's parameters that drive this motor. Each one's mode sets how its value becomes a level; the strongest wins."
      keywords="osc avatar"
      below={
        // Rows hang off a guide line from the icon above
        <div className="-ml-[21px] mt-1 border-l border-theme-border pl-[18px]">
          {feature.osc_parameters.map((param, paramIndex) => {
            const name = parameterName(param.parameter);
            const kind = catalog.parameters.find(
              (p) => p.address === param.parameter,
            )?.kind;
            const value = live.params.get(param.parameter);
            const editing =
              renaming === paramIndex || isPlaceholder(param.parameter);
            return (
              // Keyed by index on purpose: keying by the parameter name would
              // remount the field on every keystroke and lose focus
              <div key={paramIndex}>
                <div className="group/param grid h-9 grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_1.75rem] items-center gap-3 rounded-md px-2 transition-colors hover:bg-theme-raised/70">
                  {editing ? (
                    <ParameterField
                      className="h-7 py-0"
                      value={param.parameter}
                      usedElsewhere={feature.osc_parameters
                        .filter((_, i) => i !== paramIndex)
                        .map((p) => p.parameter)}
                      autoFocus={renaming === paramIndex}
                      onType={(typed) =>
                        setParam(normalizeOscParameter(typed), paramIndex, true)
                      }
                      onPick={(address) => {
                        setParam(address, paramIndex, false);
                        setRenaming(null);
                      }}
                      onEnter={() => setRenaming(null)}
                      onFocusChange={(focused) => {
                        setEditingRow(focused ? paramIndex : null);
                        if (!focused) setRenaming(null);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRenaming(paramIndex)}
                      {...tipAttrs(param.parameter, {
                        hint: "Click to change it",
                      })}
                      className="flex min-w-0 items-baseline gap-2 text-left"
                    >
                      <span className="truncate text-[13px] text-theme-text">
                        {name}
                      </span>
                      {kind && (
                        <span className="shrink-0 text-[11px] text-theme-muted">
                          {kind.toLowerCase()}
                        </span>
                      )}
                    </button>
                  )}
                  <LiveValue value={value} />
                  <Select
                    name="osc_parameter_mode"
                    className="h-7 bg-transparent py-0 text-[13px] text-theme-muted shadow-none group-hover/param:bg-theme-text/[0.05] group-hover/param:text-theme-text group-hover/param:shadow-[inset_0_-1px_0_rgb(var(--theme-border))]"
                    value={param.processing_mode}
                    onValueChange={(mode) =>
                      handleOscParamMode(mode, paramIndex)
                    }
                    options={ProcessingModes}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    {...tipAttrs("Remove")}
                    className="grid h-7 w-7 place-items-center rounded-md text-theme-muted opacity-0 transition hover:bg-theme-danger/15 hover:text-theme-danger focus-visible:opacity-100 group-hover/param:opacity-100"
                    onClick={() => removeParam(param.parameter)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="px-2">
                  {rowNote(param.parameter, paramIndex)}
                </div>
              </div>
            );
          })}
          {/* Adding is the last row */}
          <div className="py-1 pr-[2.5rem]">
            <ParameterField
              className="h-8 w-full"
              lead={<Plus className="h-3.5 w-3.5 shrink-0 text-theme-muted" />}
              placeholder={
                feature.osc_parameters.length === 0
                  ? "Add a parameter so VRChat can drive this: type or pick"
                  : "Add a parameter: type or pick from your avatar"
              }
              value={`${OSC.PARAM_PREFIX}${draft}`}
              usedElsewhere={feature.osc_parameters.map((p) => p.parameter)}
              onType={setDraft}
              onPick={addParam}
              onEnter={() => addParam(normalizeOscParameter(draft.trim()))}
            />
          </div>
        </div>
      }
    />
  );
}

/** What VRChat sends for a parameter right now: a slim bar and the number */
function LiveValue({ value }: { value: number | undefined }) {
  if (value === undefined) {
    return (
      <span
        className="text-[11px] text-theme-muted/60"
        {...tipAttrs("Nothing from VRChat yet")}
      >
        –
      </span>
    );
  }
  const level = Math.min(1, Math.max(0, Math.abs(value)));
  return (
    <span
      className="flex items-center gap-2 text-[11px] tabular-nums text-theme-muted"
      {...tipAttrs("What VRChat sends right now")}
    >
      <span className="h-1 flex-1 overflow-hidden rounded-full bg-theme-border/60">
        <span
          className="block h-full rounded-full bg-theme-primary transition-[width] duration-100"
          style={{ width: `${level * 100}%` }}
        />
      </span>
      {value.toFixed(2)}
    </span>
  );
}

function InputFilter() {
  const { feature, setToyFeature, handleFeatureAlter, check } =
    useFeatureFormContext();
  const unmatched = check?.unmatched_tags ?? [];
  const slotProps = useSlotProps();
  const FilterSlot = appExtensions.featureForm?.InputFilter;
  const tagSlot = appExtensions.featureForm?.inputFilterTag;

  function handleInputProcessor(items: string[]) {
    setToyFeature((f) => {
      const newF: FeVCToyFeature = {
        ...f,
        penetration_system: {
          ...f.penetration_system,
          pen_system_input_filter: items,
        },
      };
      handleFeatureAlter(newF);
      return newF;
    });
  }
  return (
    <SettingsRow
      icon={InputFilterIcon}
      label="Input filter"
      tip={TOOLTIP.InputFilter}
      keywords="tags zones"
      below={
        <>
          {unmatched.length > 0 && (
            <SetupWarning className="mb-1.5">
              {unmatched.length === 1 ? "This tag matches" : "These tags match"}{" "}
              no zone on your current avatar: {unmatched.join(", ")}. A tag has
              to be part of a zone&apos;s name, like the name of a socket in
              your SPS menu (capitals count).
            </SetupWarning>
          )}
          {FilterSlot && <FilterSlot {...slotProps} />}
        </>
      }
    >
      <FreeTextOptions
        className="max-w-[24rem] justify-end"
        values={feature.penetration_system.pen_system_input_filter ?? []}
        onChange={handleInputProcessor}
        placeholder="tag"
        transform={(s) => s.replaceAll(" ", "_")}
        validator={{
          // eslint-disable-next-line no-useless-escape
          re: /^[\w\/]+$/,
          message: "Only alphanumeric characters and slashes allowed",
        }}
        warnValues={unmatched}
        warnTooltip="No zone on your current avatar has this in its name"
        decorate={tagSlot && ((tag) => tagSlot(tag, slotProps))}
      />
    </SettingsRow>
  );
}

function Linear() {
  const { feature, commitLevels } = useFeatureFormContext();
  return (
    <SettingsRow
      icon={LinearSpeedIcon}
      label="Linear speed"
      tip={TOOLTIP.LinearSpeed}
    >
      <NumberStepper
        label="Linear speed"
        value={feature.feature_levels.linear_position_speed}
        min={10}
        max={1000}
        step={1}
        nudge={10}
        onCommit={(v) => commitLevels({ linear_position_speed: v })}
      />
    </SettingsRow>
  );
}

function Idle() {
  const { feature, commitLevels } = useFeatureFormContext();
  return (
    <SettingsRow
      icon={IdleSpeedIcon}
      label="Idle speed"
      tip={TOOLTIP.Idle}
      extra={<FlippedMarker flipped={feature.flip_input_float} />}
    >
      <NumberStepper
        label="Idle speed"
        value={feature.feature_levels.idle_level}
        min={0}
        max={1}
        step={0.01}
        nudge={0.05}
        scale={100}
        suffix="%"
        onCommit={(v) => commitLevels({ idle_level: v })}
      />
    </SettingsRow>
  );
}

function Range() {
  const { feature, setToyFeature, commitLevels } = useFeatureFormContext();
  const levels = feature.feature_levels;
  return (
    <SettingsRow
      icon={RangeIcon}
      label="Range"
      tip={TOOLTIP.Range}
      keywords="minimum maximum"
      extra={<FlippedMarker flipped={feature.flip_input_float} />}
    >
      <RangeSlider
        label="Range"
        value={[levels.minimum_level, levels.maximum_level]}
        onChange={([min, max]) =>
          setToyFeature((f) => ({
            ...f,
            feature_levels: {
              ...f.feature_levels,
              minimum_level: min,
              maximum_level: max,
            },
          }))
        }
        onCommit={([min, max]) =>
          commitLevels({ minimum_level: min, maximum_level: max })
        }
      />
    </SettingsRow>
  );
}

function FlipInput() {
  const { feature, handleBool } = useFeatureFormContext();
  return (
    <SettingsRow
      icon={FlipInputIcon}
      label="Flip input"
      tip={TOOLTIP.FlipInput}
    >
      <Switch
        size="small"
        aria-label="Flip input"
        checked={feature.flip_input_float}
        onCheckedChange={(checked) => handleBool(checked, "flip_input_float")}
      />
    </SettingsRow>
  );
}

function Smooth() {
  const { feature, commitLevels } = useFeatureFormContext();
  return (
    <SettingsRow icon={SmoothingIcon} label="Smooth level" tip={TOOLTIP.Smooth}>
      <NumberStepper
        label="Smooth level"
        value={feature.feature_levels.smooth_rate}
        min={1}
        max={20}
        step={1}
        onCommit={(v) => commitLevels({ smooth_rate: v })}
      />
    </SettingsRow>
  );
}

function Rate() {
  const { feature, commitLevels } = useFeatureFormContext();
  const levels = feature.feature_levels;
  return (
    <>
      <SettingsRow
        icon={RateSensitivityIcon}
        label="Rate sensitivity"
        tip={TOOLTIP.RateSensitivity}
      >
        <NumberStepper
          label="Rate sensitivity"
          value={levels.rate_sensitivity}
          min={0.25}
          max={4}
          step={0.05}
          onCommit={(v) => commitLevels({ rate_sensitivity: v })}
        />
      </SettingsRow>
      <SettingsRow
        icon={RateWindDownIcon}
        label="Rate wind-down"
        tip={TOOLTIP.Rate}
      >
        <NumberStepper
          label="Rate wind-down"
          value={levels.rate_tune}
          min={0.1}
          max={2}
          step={0.05}
          onCommit={(v) => commitLevels({ rate_tune: v })}
        />
      </SettingsRow>
    </>
  );
}

function Constant() {
  const { feature, commitLevels } = useFeatureFormContext();
  return (
    <SettingsRow
      icon={ConstantLevelIcon}
      label="Constant level"
      tip={TOOLTIP.Constant}
    >
      <NumberStepper
        label="Constant level"
        value={feature.feature_levels.constant_level}
        min={0.01}
        max={1}
        step={0.01}
        nudge={0.05}
        scale={100}
        suffix="%"
        onCommit={(v) => commitLevels({ constant_level: v })}
      />
    </SettingsRow>
  );
}
