import { Segments } from "@/components/Controls";
import { tipAttrs } from "@/components/HoverTips";
import { DiagnosticsIcon } from "@/components/icons";
import PageHeader from "@/components/PageHeader";
import { useCoreEventContext } from "@/context/CoreEvents";
import { OSC } from "@/data/constants";
import { DiagValue, LogRow, useDiagnostics } from "@/hooks/useDiagnostics";
import Button from "@/layout/Button";
import IconButton from "@/layout/IconButton";
import { copyText } from "@/lib/clipboard";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { FeDiagPort } from "@bindings/FeDiagPort";
import type { FeDiagToy } from "@bindings/FeDiagToy";
import type { FeVCToy } from "@bindings/FeVCToy";
import {
  Activity,
  Bug,
  ClipboardCopy,
  Eraser,
  Pause,
  Play,
  Power,
  Radio,
  ScrollText,
} from "lucide-react";
import { Fragment, ReactNode, useState } from "react";
import { toast } from "sonner";

/** The OSC input's module id (src-tauri toy_graph.rs OSC_MODULE) */
const OSC_MODULE = "osc";
/**
 * Toys' module ids start with this (src-tauri toy_output.rs toy_module_id).
 * Their values are the levels each motor was last sent.
 */
const TOY_MODULE_PREFIX = "toy:";

/** Log entries from the OSCQuery lookup (src-tauri osc/avatar_query.rs) */
const OSCQUERY_MODULE = "oscquery";

/** Log entries about events (src-tauri runtime/osc_routing.rs EVENTS_LOG_MODULE) */
const EVENTS_MODULE = "events";

/** Most log lines rendered at once (newest first) */
const LOG_ROWS = 500;

type Tab = "params" | "toys" | "osc" | "app";

/*
 * Live diagnostics: every value Hedon receives (e.g. each avatar
 * parameter), what each toy's settings make of it, a log of every OSC
 * message, including ones no toy uses, plus the values Hedon read from
 * VRChat's OSCQuery because VRChat never sends them, and the app's own log
 * (OSC data and OSCQuery status, events, errors). Hedon keeps the OSC port open the
 * whole time, so testers never need a separate OSC tool (switching tools
 * while VRChat runs can make VRChat stop sending OSC until it restarts).
 */
export default function Diagnostics({ toys }: { toys: FeVCToy[] }) {
  const { isEnabled, toggleIsEnabled } = useCoreEventContext();
  const [tab, setTab] = useState<Tab>("params");
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState("");
  const { view, clear } = useDiagnostics(paused);

  const needle = filter.trim().toLowerCase();
  const matches = (text: string) =>
    needle === "" || text.toLowerCase().includes(needle);

  const values = view.values
    .filter((v) => matches(v.port))
    .sort((a, b) => a.port.localeCompare(b.port));
  // What VRChat sent; everything else (toys' sent levels, other inputs)
  // goes with the toys' own values
  const paramValues = values.filter((v) => v.module === OSC_MODULE);
  const toyValues = values.filter((v) => v.module !== OSC_MODULE);
  const oscLog = view.oscLog.filter((e) => matches(`${e.label} ${e.value}`));
  const appLog = view.appLog.filter((e) => matches(`${e.label} ${e.value}`));

  async function copy() {
    const text =
      tab === "params"
        ? valuesText(paramValues, [], toys)
        : tab === "toys"
          ? valuesText(toyValues, view.toys, toys)
          : (tab === "osc" ? oscLog : appLog).map(logLine).join("\n");
    try {
      await copyText(text);
      toast.info("Copied to clipboard");
    } catch (e) {
      toast.error(`Could not copy to clipboard!\n${errorText(e)}`);
    }
  }

  return (
    <div className="flex h-full w-full flex-col">
      <PageHeader
        className="px-2 pb-2"
        icon={<DiagnosticsIcon className="h-5 w-5" />}
        title="Diagnostics"
        subtitle="Live values from VRChat, what your toys make of them, and what Hedon notices"
      />

      {!isEnabled ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <DiagnosticsIcon className="h-8 w-8 text-theme-muted" />
          <div className="text-theme-text">
            Turn Hedon on to see live values
          </div>
          <div className="max-w-md text-sm text-theme-muted">
            While it&rsquo;s on, Hedon listens to VRChat on your OSC port and
            shows everything that arrives here, so you don&rsquo;t need a
            separate OSC tool.
          </div>
          <Button onClick={toggleIsEnabled} className="flex items-center gap-2">
            <Power className="h-4 w-4" />
            Turn on
          </Button>
        </div>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2 px-2 pb-2">
            <Segments
              label="Show"
              value={tab}
              onChange={setTab}
              options={[
                { value: "params", label: "Avatar parameters", Icon: Activity },
                { value: "toys", label: "Toy debug", Icon: Bug },
                { value: "osc", label: "OSC messages", Icon: Radio },
                { value: "app", label: "App log", Icon: ScrollText },
              ]}
            />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter, e.g. OGB/ or Boop"
              aria-label="Filter"
              className="min-w-[8rem] flex-1 rounded-md border border-theme-border bg-theme-surface px-3 py-1 text-sm text-theme-text placeholder:text-theme-muted focus:border-theme-primary focus:outline-none"
            />
            <IconButton
              tip={paused ? "Resume live updates" : "Pause live updates"}
              onClick={() => setPaused((p) => !p)}
              pressed={paused}
            >
              {paused ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </IconButton>
            <IconButton
              tip="Clear (values come back when they next change)"
              onClick={clear}
            >
              <Eraser className="h-4 w-4" />
            </IconButton>
            <IconButton
              tip="Copy what's shown, e.g. for a bug report"
              onClick={copy}
            >
              <ClipboardCopy className="h-4 w-4" />
            </IconButton>
          </div>

          <div className="scrollbar min-h-0 w-full flex-1 overflow-y-auto">
            <div className="flex flex-col gap-4 px-2 pb-4 pt-1">
              {tab === "params" ? (
                <ValuesTab
                  values={paramValues}
                  toys={[]}
                  toyNames={toys}
                  matches={matches}
                  empty={{
                    title: "Avatar parameters",
                    text: "Nothing yet. Values show up here as VRChat sends them: move, or change a parameter on your avatar.",
                  }}
                />
              ) : tab === "toys" ? (
                <ValuesTab
                  values={toyValues}
                  toys={view.toys}
                  toyNames={toys}
                  matches={matches}
                  empty={{
                    title: "Toy debug",
                    text: "Nothing yet. Once a toy is connected, each motor shows here: what its settings make of each input, and the level last sent to it.",
                  }}
                />
              ) : tab === "osc" ? (
                <OscLogTab log={oscLog} />
              ) : (
                <AppLogTab log={appLog} />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ValuesTab({
  values,
  toys,
  toyNames,
  matches,
  empty,
}: {
  values: DiagValue[];
  toys: FeDiagToy[];
  toyNames: FeVCToy[];
  matches: (text: string) => boolean;
  /** What to say while there's nothing to show */
  empty: { title: string; text: string };
}) {
  // Group by module: OSC first, then other inputs and toys' sent levels in
  // name order
  const modules = [...new Set(values.map((v) => v.module))].sort((a, b) =>
    a === OSC_MODULE ? -1 : b === OSC_MODULE ? 1 : a.localeCompare(b),
  );
  const now = Date.now();

  return (
    <>
      {modules.length === 0 && toys.length === 0 && (
        <Section title={empty.title}>
          <p className="text-theme-muted">{empty.text}</p>
        </Section>
      )}
      {modules.map((module) => {
        const rows = values.filter((v) => v.module === module);
        return (
          <Section
            key={module}
            title={
              module === OSC_MODULE
                ? "Avatar parameters"
                : module.startsWith(TOY_MODULE_PREFIX)
                  ? `Sent to ${toyName(module.slice(TOY_MODULE_PREFIX.length).split(":")[0])}`
                  : `Input: ${module}`
            }
            hint={`${rows.length} ${rows.length === 1 ? "value" : "values"}`}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_7rem_3.5rem_3.5rem] items-center gap-x-3 gap-y-1">
              <ColumnHead>
                {module === OSC_MODULE ? "Parameter" : "Name"}
              </ColumnHead>
              <ColumnHead>Value</ColumnHead>
              <ColumnHead right>Rate</ColumnHead>
              <ColumnHead right>Changed</ColumnHead>
              {rows.map((v) => (
                <ValueRow key={v.port} value={v} now={now} />
              ))}
            </div>
          </Section>
        );
      })}

      {toys.map((toy) => (
        <ToySection
          key={toy.toy_id}
          toy={toy}
          name={
            toyNames.find((t) => t.toy_id === toy.toy_id)?.toy_name ??
            `Toy ${toy.toy_id}`
          }
          matches={matches}
        />
      ))}
    </>
  );
}

/**
 * Copies a parameter's name. Avatar parameters are copied without
 * /avatar/parameters/, the way a toy's parameter field takes them.
 */
async function copyParameter(name: string) {
  try {
    await copyText(name);
    toast.info(`Copied ${name}`);
  } catch (e) {
    toast.error(`Could not copy to clipboard!\n${errorText(e)}`);
  }
}

function ValueRow({ value, now }: { value: DiagValue; now: number }) {
  const short = value.port.startsWith(OSC.PARAM_PREFIX)
    ? value.port.slice(OSC.PARAM_PREFIX.length)
    : value.port;
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => copyParameter(short)}
          className="truncate rounded font-mono text-xs transition-colors hover:text-theme-primary"
          {...tipAttrs(value.port, { hint: "Click to copy" })}
        >
          {short}
        </button>
        {value.fromOscQuery && <OscQueryChip />}
      </span>
      <Level value={value.value} isBool={value.isBool} />
      <span className="text-right text-xs tabular-nums text-theme-muted">
        {value.rate >= 0.1 ? `${value.rate.toFixed(1)}/s` : "-"}
      </span>
      <span className="text-right text-xs tabular-nums text-theme-muted">
        {age(now - value.changedAt)}
      </span>
    </>
  );
}

/**
 * One toy's graph. Each motor has a chain per input (its input processor,
 * and each parameter): what each step makes of the input, then what that
 * chain last sent to the motor.
 */
function ToySection({
  toy,
  name,
  matches,
}: {
  toy: FeDiagToy;
  name: string;
  matches: (text: string) => boolean;
}) {
  const motors = [...new Set(toy.sent.map((s) => s.motor))].map((motor) => {
    const chains = toy.sent
      .filter((s) => s.motor === motor)
      .map((sent) => {
        const prefix = chainPrefix(sent.from);
        const steps = toy.ports.filter((p) => p.name.startsWith(`${prefix}/`));
        return { sent, prefix, steps };
      });
    return { motor, motorName: motor.split("/").slice(1).join("/"), chains };
  });
  const shown = motors.filter(
    (m) =>
      matches(`${name} ${m.motorName}`) ||
      m.chains.some((c) => c.steps.some((s) => matches(s.name))),
  );
  if (shown.length === 0) return null;

  return (
    <Section title={name} hint="Toy">
      <div className="flex flex-col gap-3">
        {shown.map(({ motor, motorName, chains }) => (
          <div key={motor}>
            <div className="mb-1 text-xs font-semibold text-theme-secondary">
              {motorName.replace(/_/g, " ")}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-3 gap-y-1">
              {chains.map(({ sent, prefix, steps }) => (
                <Fragment key={sent.from}>
                  {steps.map((step) => (
                    <StepRow key={step.name} step={step} motor={motor} />
                  ))}
                  <span className="text-xs font-semibold text-theme-text">
                    {stepLabel(prefix.slice(motor.length + 1))} sent
                    <span className="font-normal text-theme-muted">
                      {" "}
                      (before master intensity)
                    </span>
                  </span>
                  <Level value={sent.value} />
                </Fragment>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/**
 * The chain a sink's source belongs to: its path without the last node and
 * port, e.g. `toy:lush:0/Vibrator_0/param0` from
 * `toy:lush:0/Vibrator_0/param0/levels/out`
 */
function chainPrefix(from: string): string {
  return from.split("/").slice(0, -2).join("/");
}

function StepRow({ step, motor }: { step: FeDiagPort; motor: string }) {
  return (
    <>
      <span
        className="truncate text-xs text-theme-muted"
        {...tipAttrs(step.name)}
      >
        {stepLabel(step.name.slice(motor.length + 1))}
      </span>
      <Level value={step.value} />
    </>
  );
}

/**
 * A readable name for a graph node output, from its path under the motor:
 * `input_processor/out`, `param0/mode/out`, `param0/levels/out` and so on
 */
function stepLabel(path: string): string {
  const parts = path.split("/").filter((p) => p !== "out");
  const words: Record<string, string> = {
    input_processor: "Input processor",
    round: "rounded",
    mode: "mode",
    levels: "levels",
  };
  return parts
    .map((p) => {
      const param = /^param(\d+)$/.exec(p);
      if (param) return `Parameter ${Number(param[1]) + 1}`;
      return words[p] ?? p;
    })
    .join(" › ");
}

/** The newest `LOG_ROWS` entries, newest first, and the section's hint */
function newestFirst(log: LogRow[]) {
  return {
    rows: log.slice(-LOG_ROWS).reverse(),
    hint: `Newest first${log.length > LOG_ROWS ? `, last ${LOG_ROWS}` : ""}`,
  };
}

function OscLogTab({ log }: { log: LogRow[] }) {
  if (log.length === 0) {
    return (
      <Section title="OSC messages">
        <p className="text-theme-muted">
          Nothing yet. Every OSC message Hedon receives shows up here, including
          ones no toy uses, and values Hedon reads from VRChat&rsquo;s OSCQuery
          (marked OSCQuery).
        </p>
      </Section>
    );
  }
  const { rows, hint } = newestFirst(log);
  return (
    <Section title="OSC messages" hint={hint}>
      <div className="flex flex-col font-mono text-xs">
        {rows.map((e) => (
          <div
            key={e.id}
            className={cn(
              "grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-0.5",
              e.label.startsWith("/avatar/change") && "text-theme-secondary",
            )}
          >
            <span className="text-right tabular-nums text-theme-muted">
              {clock(e.at)}
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate" {...tipAttrs(e.label)}>
                {e.label}
              </span>
              {e.module === OSCQUERY_MODULE && <OscQueryChip />}
            </span>
            <span className="text-theme-muted">{e.value}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** A toy's name from its module id: its name in lower case, joined by _ */
function toyName(id: string): string {
  return id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Where an app log entry came from, in words */
function source(e: LogRow): string {
  if (e.module === EVENTS_MODULE) {
    // Events are labelled with what sent them, e.g. "vrchat" or "toy:lush:0"
    const [kind, name] = e.label.split(":");
    if (kind === "vrchat") return "VRChat";
    if (kind === "toy") return name ? toyName(name) : "Toy";
    return e.label;
  }
  return e.label;
}

function AppLogTab({ log }: { log: LogRow[] }) {
  if (log.length === 0) {
    return (
      <Section title="App log">
        <p className="text-theme-muted">
          Nothing yet. What Hedon notices shows up here: VRChat sending or not,
          avatar lookups over OSCQuery, a toy connecting or starting and
          stopping, and errors.
        </p>
      </Section>
    );
  }
  const { rows, hint } = newestFirst(log);
  return (
    <Section title="App log" hint={hint}>
      <div className="flex flex-col text-xs">
        {rows.map((e) => (
          <div
            key={e.id}
            className="grid grid-cols-[5.5rem_7.5rem_minmax(0,1fr)] items-baseline gap-x-3 border-b border-theme-border/30 py-1 last:border-b-0"
          >
            <span className="text-right font-mono tabular-nums text-theme-muted">
              {clock(e.at)}
            </span>
            <span
              className="truncate font-semibold text-theme-secondary"
              {...tipAttrs(source(e))}
            >
              {source(e)}
            </span>
            <span className="min-w-0 break-words text-theme-text">
              {e.value}
            </span>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Marks a value read from VRChat's OSCQuery rather than sent over OSC */
function OscQueryChip() {
  return (
    <span
      className="shrink-0 rounded bg-theme-primary/15 px-1 font-sans text-[0.6rem] leading-4 text-theme-primary"
      {...tipAttrs(
        "Read from VRChat's OSCQuery: VRChat hasn't sent it over OSC. It's set when the avatar loads and Hedon needs it, e.g. an SPS plug's length.",
      )}
    >
      OSCQuery
    </span>
  );
}

/** A 0 to 1 level as a bar and number, true/false for booleans */
function Level({
  value,
  isBool = false,
}: {
  value: number | null;
  isBool?: boolean;
}) {
  if (value === null) {
    return <span className="text-xs text-theme-muted">nothing yet</span>;
  }
  if (isBool) {
    return (
      <span
        className={cn(
          "text-xs font-semibold",
          value >= 0.5 ? "text-theme-success" : "text-theme-muted",
        )}
      >
        {value >= 0.5 ? "true" : "false"}
      </span>
    );
  }
  const fill = Math.min(Math.max(value, 0), 1);
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-theme-border/60">
        <span
          className="block h-full rounded-full bg-theme-primary"
          style={{ width: `${fill * 100}%` }}
        />
      </span>
      <span className="w-10 text-right text-xs tabular-nums">
        {formatNumber(value)}
      </span>
    </span>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-theme-border/60 bg-theme-raised p-4 text-left text-sm">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-theme-secondary">
          {title}
        </h2>
        {hint && <span className="text-xs text-theme-muted">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function ColumnHead({
  children,
  right = false,
}: {
  children: ReactNode;
  right?: boolean;
}) {
  return (
    <span
      className={cn(
        "text-[0.7rem] font-semibold uppercase tracking-wider text-theme-muted",
        right && "text-right",
      )}
    >
      {children}
    </span>
  );
}

/** Up to 3 decimals, without trailing zeros */
function formatNumber(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function age(ms: number): string {
  if (ms < 1000) return "now";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`;
}

/** Seconds since diagnostics started, like osc-tool's timestamps */
/** A time of day to the millisecond, e.g. 21:04:09.120 */
function clock(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, "0")}`;
}

/** A log entry the way `osc-tool listen` prints a message */
function logLine(e: LogRow): string {
  const stamp = clock(e.at);
  return e.value ? `${stamp}  ${e.label}  ${e.value}` : `${stamp}  ${e.label}`;
}

/** A values tab as plain text, for bug reports */
function valuesText(
  values: DiagValue[],
  toys: FeDiagToy[],
  toyNames: FeVCToy[],
): string {
  const lines = values.map(
    (v) =>
      `${v.module}  ${v.port}  ${v.isBool ? (v.value >= 0.5 ? "true" : "false") : formatNumber(v.value)}${v.fromOscQuery ? "  (from OSCQuery)" : ""}`,
  );
  for (const toy of toys) {
    const name =
      toyNames.find((t) => t.toy_id === toy.toy_id)?.toy_name ??
      `Toy ${toy.toy_id}`;
    lines.push("", `${name}:`);
    for (const p of toy.ports) {
      lines.push(
        `  ${p.name}  ${p.value === null ? "-" : formatNumber(p.value)}`,
      );
    }
    for (const sent of toy.sent) {
      lines.push(
        `  ${sent.from} -> ${sent.motor}  ${sent.value === null ? "-" : formatNumber(sent.value)}`,
      );
    }
  }
  return lines.join("\n");
}
