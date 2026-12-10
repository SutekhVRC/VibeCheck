import EditableNumber from "@/components/EditableNumber";
import { tipAttrs } from "@/components/HoverTips";
import { copyText } from "@/lib/clipboard";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Check, Copy, Minus, Plus, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

/*
 * Controls sized to what they hold, for settings rows (style guide in the
 * private improvements notes): segments for a few choices, a stepper for
 * small numbers or a short list, a level slider with marks and its value
 * in a pill, and read-only values as text with a copy button.
 */

export type Segment<T extends string> = {
  value: T;
  label: string;
  Icon?: LucideIcon;
  tip?: string;
};

/** A few choices side by side; the marker slides to the chosen one */
export function Segments<T extends string>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: Segment<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [marker, setMarker] = useState<{ left: number; width: number } | null>(
    null,
  );

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      const chosen = el.querySelector<HTMLElement>('[aria-checked="true"]');
      setMarker(
        chosen ? { left: chosen.offsetLeft, width: chosen.offsetWidth } : null,
      );
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(el);
    return () => resize.disconnect();
  }, [value]);

  return (
    <div
      ref={box}
      role="radiogroup"
      aria-label={label}
      className={cn(
        "relative inline-flex rounded-md bg-theme-background p-0.5 shadow-[inset_0_1px_2px_rgb(0_0_0/0.35)]",
        disabled && "opacity-60",
      )}
    >
      {marker && (
        <span
          aria-hidden
          className="absolute bottom-0.5 top-0.5 rounded-sm bg-theme-raised shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-[left,width] duration-300 ease-out motion-reduce:transition-none"
          style={{ left: marker.left, width: marker.width }}
        />
      )}
      {options.map(({ value: v, label: text, Icon, tip }) => {
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => !on && onChange(v)}
            {...(tip ? tipAttrs(tip) : {})}
            className={cn(
              "relative z-[1] inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 py-1 text-[13px] transition-colors disabled:cursor-not-allowed",
              on
                ? "font-medium text-theme-text"
                : "text-theme-muted hover:text-theme-text",
            )}
          >
            {Icon && (
              <Icon className={cn("h-3.5 w-3.5", on && "text-theme-primary")} />
            )}
            {text}
          </button>
        );
      })}
    </div>
  );
}

/** − value +, stepping through a short list of choices */
export function Stepper<T>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
}) {
  const at = options.findIndex((o) => o.value === value);
  const current = options[at]?.label ?? String(value);
  const step = (by: number) => {
    const next = options[at + by];
    if (next) onChange(next.value);
  };
  const button =
    "grid h-7 w-7 place-items-center text-theme-muted transition-colors hover:bg-theme-raised hover:text-theme-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center overflow-hidden rounded-md border border-theme-border bg-theme-background"
    >
      <button
        type="button"
        aria-label={`Less ${label.toLowerCase()}`}
        disabled={disabled || at <= 0}
        onClick={() => step(-1)}
        className={button}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span
        aria-live="polite"
        className="min-w-[4.5rem] border-x border-theme-border px-2 text-center text-[13px] tabular-nums text-theme-text"
      >
        {current}
      </span>
      <button
        type="button"
        aria-label={`More ${label.toLowerCase()}`}
        disabled={disabled || at < 0 || at >= options.length - 1}
        onClick={() => step(1)}
        className={button}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

const MARKS = [0, 25, 50, 75, 100];

/**
 * A 0 to 1 level: a slider with marks under it and the value in a
 * pill beside it (click the pill to type one). `onChange` follows the
 * drag; `onCommit` saves when it ends.
 */
export function LevelSlider({
  value,
  onChange,
  onCommit,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-[clamp(8rem,22vw,15rem)] pt-3">
        <SliderPrimitive.Root
          min={0}
          max={1}
          step={0.01}
          value={[value]}
          onValueChange={(v) => onChange(v[0])}
          onValueCommit={(v) => onCommit(v[0])}
          aria-label={label}
          className="relative flex h-4 cursor-ew-resize touch-none select-none items-center"
        >
          <SliderPrimitive.Track className="relative h-1 grow overflow-hidden rounded-full bg-theme-border">
            <SliderPrimitive.Range className="absolute h-full rounded-full bg-theme-primary" />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border-2 border-theme-primary bg-theme-text shadow transition-[box-shadow,transform] hover:scale-110 hover:shadow-[0_0_0_4px_rgb(var(--theme-primary)/0.2)] focus:outline-none focus-visible:shadow-[0_0_0_4px_rgb(var(--theme-primary)/0.35)]" />
        </SliderPrimitive.Root>
        <div className="mt-1 flex justify-between px-[3px] text-[10px] tabular-nums text-theme-muted">
          {MARKS.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      </div>
      <EditableNumber
        variant="pill"
        value={value}
        min={0}
        max={1}
        step={0.01}
        scale={100}
        suffix="%"
        onCommit={onCommit}
        label={label}
      />
    </div>
  );
}

/** A value to read, not edit (an address, a port): text and a copy button */
export function CopyValue({
  text,
  copy = text,
  mono = true,
}: {
  text: string;
  /** What's copied, if not the text shown */
  copy?: string;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  async function onCopy() {
    try {
      await copyText(copy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      toast.error(`Could not copy\n${errorText(e)}`);
    }
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-theme-text">
      <span className={cn(mono && "font-mono text-[12.5px] tracking-[0.01em]")}>
        {text}
      </span>
      <button
        type="button"
        onClick={onCopy}
        aria-label={`Copy ${copy}`}
        {...tipAttrs(copied ? "Copied" : "Copy")}
        className={cn(
          "grid h-[26px] w-[26px] place-items-center rounded-md transition-colors hover:bg-theme-raised",
          copied
            ? "text-theme-success"
            : "text-theme-muted hover:text-theme-text",
        )}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </span>
  );
}

/**
 * − number +: the buttons nudge it by `nudge`, clicking the number types
 * one. `scale` and `suffix` as in EditableNumber (0 to 1 shown as 0–100%).
 */
export function NumberStepper({
  value,
  min,
  max,
  step,
  nudge = step,
  scale = 1,
  suffix,
  onCommit,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  nudge?: number;
  scale?: number;
  suffix?: string;
  onCommit: (value: number) => void;
  label: string;
}) {
  const move = (by: number) => {
    const next = Math.min(max, Math.max(min, value + by));
    // Trim floating point noise like 0.30000000000000004
    onCommit(Number(next.toFixed(6)));
  };
  const button =
    "grid h-7 w-7 place-items-center text-theme-muted transition-colors hover:bg-theme-raised hover:text-theme-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center overflow-hidden rounded-md border border-theme-border bg-theme-background"
    >
      <button
        type="button"
        aria-label={`Less ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => move(-nudge)}
        className={button}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="grid min-w-[3.5rem] place-items-center border-x border-theme-border px-1 text-[13px]">
        <EditableNumber
          variant="bare"
          value={value}
          min={min}
          max={max}
          step={step}
          scale={scale}
          suffix={suffix}
          onCommit={onCommit}
          label={label}
        />
      </span>
      <button
        type="button"
        aria-label={`More ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => move(nudge)}
        className={button}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * A 0 to 1 range: one slider with two handles, marks under it,
 * and the range in a pill ("10–80%"). `onChange` follows the drag;
 * `onCommit` saves when it ends.
 */
export function RangeSlider({
  value,
  onChange,
  onCommit,
  label,
}: {
  value: [number, number];
  onChange: (value: [number, number]) => void;
  onCommit: (value: [number, number]) => void;
  label: string;
}) {
  const thumb =
    "block h-4 w-4 rounded-full border-2 border-theme-primary bg-theme-text shadow transition-[box-shadow,transform] hover:scale-110 hover:shadow-[0_0_0_4px_rgb(var(--theme-primary)/0.2)] focus:outline-none focus-visible:shadow-[0_0_0_4px_rgb(var(--theme-primary)/0.35)]";
  const pct = (v: number) => Math.round(v * 100);
  return (
    <div className="flex items-center gap-3">
      <div className="w-[clamp(8rem,22vw,15rem)] pt-3">
        <SliderPrimitive.Root
          min={0}
          max={1}
          step={0.01}
          minStepsBetweenThumbs={0}
          value={value}
          onValueChange={(v) => onChange([v[0], v[1]])}
          onValueCommit={(v) => onCommit([v[0], v[1]])}
          aria-label={label}
          className="relative flex h-4 cursor-ew-resize touch-none select-none items-center"
        >
          <SliderPrimitive.Track className="relative h-1 grow overflow-hidden rounded-full bg-theme-border">
            <SliderPrimitive.Range className="absolute h-full rounded-full bg-theme-primary" />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            aria-label={`${label} minimum`}
            className={thumb}
          />
          <SliderPrimitive.Thumb
            aria-label={`${label} maximum`}
            className={thumb}
          />
        </SliderPrimitive.Root>
        <div className="mt-1 flex justify-between px-[3px] text-[10px] tabular-nums text-theme-muted">
          {MARKS.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      </div>
      <span className="inline-flex min-w-[4.75rem] items-center justify-center rounded-full bg-theme-primary/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-theme-primary">
        <EditableNumber
          variant="bare"
          value={value[0]}
          min={0}
          max={value[1]}
          step={0.01}
          scale={100}
          onCommit={(v) => onCommit([v, value[1]])}
          label={`${label} minimum`}
        />
        –
        <EditableNumber
          variant="bare"
          value={value[1]}
          min={value[0]}
          max={1}
          step={0.01}
          scale={100}
          onCommit={(v) => onCommit([value[0], v])}
          label={`${label} maximum`}
        />
        %
      </span>
      <span className="sr-only">
        {pct(value[0])} to {pct(value[1])} percent
      </span>
    </div>
  );
}
