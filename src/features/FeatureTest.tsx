import EditableNumber from "@/components/EditableNumber";
import { tipAttrs } from "@/components/HoverTips";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TOOLTIP } from "@/data/constants";
import useSimulate from "@/hooks/useSimulate";
import Slider from "@/layout/Slider";
import Switch from "@/layout/Switch";
import type { FeVCToy } from "@bindings/FeVCToy";
import type { FeVCToyFeature } from "@bindings/FeVCToyFeature";
import { Play } from "lucide-react";

/** As the toy's other title bar buttons (Toy settings, ⋯) */
const triggerClass =
  "grid h-8 w-8 place-items-center rounded-md border border-transparent text-theme-muted transition-colors hover:border-theme-border hover:bg-theme-raised hover:text-theme-text data-[state=open]:border-theme-primary/60 data-[state=open]:bg-theme-primary/15 data-[state=open]:text-theme-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-transparent disabled:hover:bg-transparent";

/*
 * Test, in the toy's title bar, for the selected motor. Opens a small panel to run the
 * feature at a chosen power. The panel uses the existing simulate logic,
 * which stops the motor when the panel closes (it unmounts).
 */
export default function FeatureTest({
  toy,
  feature,
  label,
}: {
  toy: FeVCToy;
  feature: FeVCToyFeature;
  label: string;
}) {
  const unavailableReason =
    toy.toy_id == null
      ? "Connect the toy to test it"
      : feature.feature_levels.idle_level > 0
        ? "Set Idle Speed to 0 to test this feature"
        : null;

  if (unavailableReason) {
    return (
      // span: disabled buttons don't get the hover a tip needs
      <span {...tipAttrs(unavailableReason, { title: `Test ${label}` })}>
        <button
          type="button"
          disabled
          aria-label="Test"
          className={triggerClass}
        >
          <Play className="h-4 w-4" />
        </button>
      </span>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Test ${label}`}
          {...tipAttrs(`Test ${label}`, {
            hint: "A short run at a power you choose",
          })}
          className={triggerClass}
        >
          <Play className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-80 rounded-[10px] border-theme-border bg-theme-raised text-sm shadow-theme-pop"
      >
        <TestPanel toy={toy} feature={feature} label={label} />
      </PopoverContent>
    </Popover>
  );
}

function TestPanel({
  toy,
  feature,
  label,
}: {
  toy: FeVCToy;
  feature: FeVCToyFeature;
  label: string;
}) {
  const {
    simulateEnabled,
    simulateLevel,
    toggleSimulate,
    simulateOnValueChange,
    simulateOnValueCommit,
  } = useSimulate(toy.toy_id, feature);

  if (simulateEnabled === null) {
    return (
      <div className="text-theme-muted">This feature can&apos;t be tested.</div>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-left">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-theme-text">Test {label}</div>
          <div className="text-xs text-theme-muted">
            {TOOLTIP.Simulate.text}
          </div>
        </div>
        <Switch
          checked={simulateEnabled}
          onCheckedChange={toggleSimulate}
          aria-label="Run test"
        />
      </div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Slider
            multiply={100}
            disabled={!simulateEnabled}
            min={0}
            max={1}
            step={0.01}
            value={[simulateLevel]}
            onValueChange={(e) => simulateOnValueChange(e[0])}
            onValueCommit={() => simulateOnValueCommit()}
          />
        </div>
        <EditableNumber
          value={simulateLevel}
          min={0}
          max={1}
          step={0.01}
          scale={100}
          disabled={!simulateEnabled}
          onCommit={(v) => simulateOnValueChange(v)}
          label="Test power"
        />
      </div>
      <div className="text-xs text-theme-muted">
        Stops when you close this panel.
      </div>
    </div>
  );
}
