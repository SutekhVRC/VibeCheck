import {
  AboutIcon,
  AppearanceIcon,
  AutomaticIcon,
  ExpandAdvancedIcon,
  GeneralIcon,
  ListeningOnIcon,
  LogFilesIcon,
  ManualIcon,
  MasterIntensityIcon,
  MinimizeOnExitIcon,
  NotificationsIcon,
  OpenToySettingsIcon,
  PortIcon,
  ResetIcon,
  ScanLengthIcon,
  ScanOnDisconnectIcon,
  SendingToIcon,
  SettingsIcon,
  StartMinimizedIcon,
  StatusFoundIcon,
  StatusHeldIcon,
  StatusOffIcon,
  StatusSearchingIcon,
  ToysIcon,
  TroubleshootingIcon,
  TurnOnWhenScanningIcon,
  VrchatIcon,
} from "@/components/icons";
import { StatusIcon } from "@/components/StatusIcon";
import { errorCode, errorText } from "@/lib/errors";
import { trackSave } from "@/lib/saveStatus";
import type { FeHedonConfig } from "@bindings/FeHedonConfig";
import type { FeOscData } from "@bindings/FeOscData";
import type { FeOscMode } from "@bindings/FeOscMode";
import type { FeOscQueryStatus } from "@bindings/FeOscQueryStatus";
import { invoke } from "@tauri-apps/api/core";
import { FolderOpen, Puzzle } from "lucide-react";
import { type ComponentType, FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CopyValue,
  LevelSlider,
  Segments,
  Stepper,
} from "../components/Controls";
import { tipAttrs } from "../components/HoverTips";
import SettingsPage, {
  SettingsBlock,
  SettingsRow,
  type SettingsSectionDef,
} from "../components/SettingsPage";
import UpdateButton from "../components/UpdateButton";
import { useCoreEventContext } from "../context/CoreEvents";
import { INVOKE, TOOLTIP } from "../data/constants";
import { appExtensions } from "../extensions";
import type { StatusLight } from "../extensions/types";
import type { UpdateStatus } from "../hooks/useUpdate";
import Button from "../layout/Button";
import Switch from "../layout/Switch";
import LicensesRow from "./LicensesRow";
import SurfaceSettings from "./SurfaceSettings";
import ThemePicker from "./ThemePicker";
import ToyConnection from "./ToyConnection";

const UPDATE: Record<UpdateStatus, { text: string; light: StatusLight }> = {
  checking: { text: "Checking for updates…", light: "partial" },
  available: { text: "An update is ready", light: "partial" },
  current: { text: "Up to date", light: "ok" },
  failed: { text: "Couldn't check for updates", light: "problem" },
  off: { text: "", light: "off" },
};

const ADDRESS_PATTERN = String.raw`^((25[0-5]|(2[0-4]|1\d|[1-9]|)\d)\.?\b){4}:\d{1,5}$`;

/** Scan length choices, in seconds (0: until stopped) */
const SCAN_LENGTHS: [number, string][] = [
  [10, "10 s"],
  [30, "30 s"],
  [60, "1 min"],
  [120, "2 min"],
  [300, "5 min"],
  [0, "Until stopped"],
];

/** The choices, with a length set by hand in Config.json in its place */
function scanLengthOptions(current: number) {
  const order = (s: number) => (s === 0 ? Infinity : s);
  return [...new Set([...SCAN_LENGTHS.map(([s]) => s), current])]
    .sort((a, b) => order(a) - order(b))
    .map((s) => ({
      value: s,
      label: SCAN_LENGTHS.find(([x]) => x === s)?.[1] ?? `${s} s`,
    }));
}

/** How often the OSCQuery status refreshes while Settings is open */
const OSCQUERY_STATUS_MS = 3000;

/** How long the reset buttons wait for the confirming second click */
const CONFIRM_TIMEOUT_MS = 4000;

type GeneralKey =
  | "scan_on_disconnect"
  | "minimize_on_exit"
  | "start_minimized"
  | "desktop_notifications"
  | "show_toy_advanced"
  | "show_feature_advanced";

type GeneralSettings = Pick<FeHedonConfig, GeneralKey>;

// The app's own toggles, in General (scan on disconnect is in Toys)
const GENERAL_TOGGLES: {
  key: GeneralKey;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  tooltip: (typeof TOOLTIP)[keyof typeof TOOLTIP];
}[] = [
  {
    key: "minimize_on_exit",
    label: "Minimize on exit",
    Icon: MinimizeOnExitIcon,
    tooltip: TOOLTIP.MinimizeOnExit,
  },
  {
    key: "start_minimized",
    label: "Start minimized",
    Icon: StartMinimizedIcon,
    tooltip: TOOLTIP.StartMinimized,
  },
  {
    key: "desktop_notifications",
    label: "Notifications",
    Icon: NotificationsIcon,
    tooltip: TOOLTIP.DesktopNotifications,
  },
  {
    key: "show_toy_advanced",
    label: "Open toy settings",
    Icon: OpenToySettingsIcon,
    tooltip: TOOLTIP.AdvancedToy,
  },
  {
    key: "show_feature_advanced",
    label: "Open More",
    Icon: ExpandAdvancedIcon,
    tooltip: TOOLTIP.AdvancedFeature,
  },
];

function pickGeneral(config: FeHedonConfig): GeneralSettings {
  return {
    scan_on_disconnect: config.scan_on_disconnect,
    minimize_on_exit: config.minimize_on_exit,
    start_minimized: config.start_minimized,
    desktop_notifications: config.desktop_notifications,
    show_toy_advanced: config.show_toy_advanced,
    show_feature_advanced: config.show_feature_advanced,
  };
}

/** Polls OSCQuery mode's status while `enabled` */
function useOscQueryStatus(enabled: boolean) {
  const [status, setStatus] = useState<FeOscQueryStatus | null>(null);
  useEffect(() => {
    if (!enabled) {
      setStatus(null);
      return;
    }
    let cancelled = false;
    async function refresh() {
      try {
        const s = await invoke<FeOscQueryStatus>(INVOKE.GET_OSCQUERY_STATUS);
        if (!cancelled) setStatus(s);
      } catch {
        // Keep the last status; it refreshes again shortly
      }
    }
    refresh();
    const timer = setInterval(refresh, OSCQUERY_STATUS_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled]);
  return [status, setStatus] as const;
}

/** Automatic mode's rows: Hedon's port, VRChat, and port 9001 */
function OscQueryRows({
  status,
  onStatus,
  disabled,
  port,
}: {
  status: FeOscQueryStatus | null;
  onStatus: (status: FeOscQueryStatus) => void;
  disabled: boolean;
  port: number | null;
}) {
  const [changingPort, setChangingPort] = useState(false);

  async function letGo(value: boolean) {
    setChangingPort(true);
    try {
      const next = await invoke<FeOscQueryStatus>(
        INVOKE.SET_DEFAULT_PORT_LET_GO,
        { letGo: value },
      );
      onStatus(next);
      if (!value && !next.holding_default_port) {
        toast.info(
          "Another app is using port 9001\nHedon will hold it once it's free",
        );
      }
    } catch (e) {
      toast.error(`Could not change port 9001!\n${errorText(e)}`);
    } finally {
      setChangingPort(false);
    }
  }

  const listening = status?.advertising ?? null;
  return (
    <>
      <SettingsRow
        icon={ListeningOnIcon}
        label="Listening"
        tip="Hedon's own port, on all network interfaces (reachable from your local network). VRChat finds it on its own and sends there, so it doesn't clash with other OSC apps."
        sub={
          status?.error
            ? `Couldn't advertise Hedon: ${status.error}`
            : undefined
        }
        subTone="danger"
        keywords="port oscquery"
      >
        {listening ? (
          <CopyValue text={`port ${listening}`} copy={String(listening)} />
        ) : (
          <span className="text-theme-muted">
            {port ? `port ${port}, starting…` : "starting…"}
          </span>
        )}
      </SettingsRow>
      <SettingsRow
        icon={VrchatIcon}
        label="VRChat"
        tip="Whether VRChat has been found over OSCQuery. If it doesn't send anything, turn OSC off and on again in VRChat's Action Menu, or use Manual."
        light={status?.vrchat ? "ok" : "off"}
        lightTip={
          status?.vrchat
            ? `Battery levels go to ${status.vrchat}`
            : "Is VRChat running with OSC on?"
        }
      >
        {status?.vrchat ? (
          <StatusIcon Icon={StatusFoundIcon} tone="success" tip="Found" />
        ) : (
          <StatusIcon
            Icon={StatusSearchingIcon}
            tone="warning"
            tip="Not found yet"
          />
        )}
      </SettingsRow>
      <SettingsRow
        icon={PortIcon}
        label="Port 9001"
        tip="VRChat's default port. Hedon holds it so VRChat's sends there don't fail."
      >
        {status?.advertising && (
          <StatusIcon
            {...(status.holding_default_port
              ? {
                  Icon: StatusHeldIcon,
                  tone: "success",
                  tip: "Held by Hedon",
                }
              : status.default_port_let_go
                ? {
                    Icon: StatusOffIcon,
                    tone: "muted",
                    tip: "Let go until Hedon restarts",
                  }
                : {
                    Icon: StatusOffIcon,
                    tone: "warning",
                    tip: "In use by another app",
                  })}
          />
        )}
        {status?.advertising != null &&
          (status.holding_default_port || status.default_port_let_go) && (
            <Button
              type="button"
              variant="secondary"
              disabled={disabled || changingPort}
              onClick={() => letGo(!status.default_port_let_go)}
              {...tipAttrs(
                status.default_port_let_go
                  ? "Hold port 9001 again, so VRChat's sends there don't fail."
                  : "Lets another app use port 9001, until Hedon restarts. Start that app soon: while nothing uses the port, VRChat's sends there fail, and on Linux (Proton) VRChat can stop sending OSC until it restarts.",
              )}
              className="m-0 whitespace-nowrap px-3 py-0.5 text-[13px]"
            >
              {status.default_port_let_go ? "Hold again" : "Let go"}
            </Button>
          )}
      </SettingsRow>
    </>
  );
}

/** Whether VRChat's OSC data reaches Hedon, as a light */
function oscLight(
  isEnabled: boolean,
  reconnecting: boolean,
  data: FeOscData,
): { light: StatusLight; text: string } {
  if (reconnecting) return { light: "partial", text: "Reconnecting…" };
  if (!isEnabled || data === "Off")
    return { light: "off", text: "Hedon is off" };
  if (data === "Receiving")
    return { light: "ok", text: "VRChat's data is arriving" };
  if (data === "NotArriving")
    return {
      light: "problem",
      text: "VRChat is running, but nothing is arriving",
    };
  return { light: "partial", text: "Nothing received yet" };
}

function AddressInput({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      name={name}
      aria-label={name}
      className="theme-input w-44 font-mono text-[12.5px]"
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      pattern={ADDRESS_PATTERN}
      onInvalid={(e) =>
        (e.target as HTMLInputElement).setCustomValidity("Enter valid IP:PORT")
      }
      onInput={(e) => (e.target as HTMLInputElement).setCustomValidity("")}
    />
  );
}

export default function Config({
  config,
  refreshConfig,
  canUpdate,
  updateStatus,
  version,
  appName,
  disableOnPortChange,
}: {
  config: FeHedonConfig;
  refreshConfig: () => Promise<void>;
  canUpdate: boolean;
  updateStatus: UpdateStatus;
  version: string;
  /** The app's product name, e.g. Hedon */
  appName: string;
  disableOnPortChange: () => Promise<void>;
}) {
  const {
    isEnabled,
    isReconnecting,
    changeConnection,
    autoEnableOnScan,
    setAutoEnableOnScan,
    oscData,
  } = useCoreEventContext();

  // Toggles save instantly; kept locally so the switch flips immediately
  const [general, setGeneral] = useState(() => pickGeneral(config));

  // Kept locally while dragging; saved when the drag ends
  const [intensity, setIntensity] = useState(config.master_intensity);
  // Follows changes made outside the window
  useEffect(() => {
    setIntensity(config.master_intensity);
  }, [config.master_intensity]);

  // Address edits are a draft until applied (applying turns the app off)
  const [draft, setDraft] = useState({
    bind: config.networking.bind,
    remote: config.networking.remote,
  });
  const connectionDirty =
    draft.bind !== config.networking.bind ||
    draft.remote !== config.networking.remote;

  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(false), CONFIRM_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [confirmReset]);

  const [confirmSettingsReset, setConfirmSettingsReset] = useState(false);
  useEffect(() => {
    if (!confirmSettingsReset) return;
    const t = setTimeout(
      () => setConfirmSettingsReset(false),
      CONFIRM_TIMEOUT_MS,
    );
    return () => clearTimeout(t);
  }, [confirmSettingsReset]);

  async function saveToggle(key: GeneralKey, value: boolean) {
    const next = { ...general, [key]: value };
    setGeneral(next);
    try {
      // Always send the *saved* addresses, never a half-typed draft
      await trackSave(
        invoke(INVOKE.SET_CONFIG, { feVcConfig: { ...config, ...next } }),
      );
      await refreshConfig();
    } catch (e) {
      setGeneral((g) => ({ ...g, [key]: !value }));
      toast.error(`Could not save setting!\n${errorText(e)}`);
    }
  }

  async function saveIntensity(value: number) {
    const previous = config.master_intensity;
    setIntensity(value);
    try {
      await trackSave(
        invoke(INVOKE.SET_CONFIG, {
          feVcConfig: { ...config, ...general, master_intensity: value },
        }),
      );
      await refreshConfig();
    } catch (e) {
      setIntensity(previous);
      toast.error(`Could not save master intensity!\n${errorText(e)}`);
    }
  }

  async function saveScanLength(seconds: number) {
    try {
      await trackSave(
        invoke(INVOKE.SET_CONFIG, {
          feVcConfig: { ...config, ...general, scan_length: seconds },
        }),
      );
      await refreshConfig();
    } catch (e) {
      toast.error(`Could not save scan length!\n${errorText(e)}`);
    }
  }

  const mode = config.networking.mode;
  const [oscQueryStatus, setOscQueryStatus] = useOscQueryStatus(
    mode === "OscQuery",
  );

  // Switching mode applies straight away, like changing the addresses does.
  // If Hedon is on, it reconnects.
  async function switchMode(next: FeOscMode) {
    if (next === mode) return;
    try {
      const on = await changeConnection(async () => {
        await trackSave(
          invoke(INVOKE.SET_CONFIG, {
            feVcConfig: {
              ...config,
              ...general,
              networking: { ...config.networking, mode: next },
            },
          }),
        );
        await refreshConfig();
      });
      toast.info(
        (next === "OscQuery"
          ? "Switched to automatic (OSCQuery)"
          : "Switched to manual addresses") + (on ? " and reconnected" : ""),
      );
    } catch (e) {
      toast.error(`Could not switch connection mode!\n${errorText(e)}`);
    }
  }

  async function applyConnection(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const on = await changeConnection(async () => {
        await trackSave(
          invoke(INVOKE.SET_CONFIG, {
            feVcConfig: {
              ...config,
              ...general,
              // Spread keeps fields we don't edit here (mode, oscquery_port)
              networking: { ...config.networking, ...draft },
            },
          }),
        );
        await refreshConfig();
      });
      toast.info(
        on
          ? "Connection settings applied and reconnected"
          : "Connection settings applied",
      );
    } catch (e) {
      toast.error(`Could not save connection settings!\n${errorText(e)}`);
    }
  }

  async function resetOsc() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    try {
      const cleared = await invoke<string[]>(INVOKE.CLEAR_OSC_CONFIG);
      toast.info(
        `Cleared avatar OSC configs. Reload your avatar in VRChat.\n${cleared.join("\n")}`,
      );
    } catch (e) {
      if (errorCode(e) === "VRChatOscNotFound") {
        toast.error(
          "Couldn't find VRChat's OSC folder\nIn VRChat, use Action Menu > Options > OSC > Reset Config instead",
        );
      } else {
        toast.error(`Could not clear avatar OSC configs!\n${errorText(e)}`);
      }
    }
  }

  // Every app setting back to its default; toy settings stay. Turns
  // Hedon off first, since the connection settings reset too.
  async function openLogFolder() {
    try {
      await invoke(INVOKE.OPEN_LOG_FOLDER);
    } catch (e) {
      toast.error(`Could not open the log folder\n${errorText(e)}`);
    }
  }

  // Bumped by each reset, to start the toy connection row over
  const [resets, setResets] = useState(0);

  async function resetSettings() {
    if (!confirmSettingsReset) {
      setConfirmSettingsReset(true);
      return;
    }
    setConfirmSettingsReset(false);
    try {
      await disableOnPortChange();
      await trackSave(invoke(INVOKE.RESET_CONFIG));
      const fresh = await invoke<FeHedonConfig>(INVOKE.GET_CONFIG);
      // The page keeps its own copies of these, so bring them back in line
      setGeneral(pickGeneral(fresh));
      setIntensity(fresh.master_intensity);
      setDraft({
        bind: fresh.networking.bind,
        remote: fresh.networking.remote,
      });
      await refreshConfig();
      setResets((n) => n + 1);
      toast.info("Settings reset to defaults. Turn Hedon back on.");
    } catch (e) {
      toast.error(`Could not reset settings!\n${errorText(e)}`);
    }
  }

  const osc = oscLight(isEnabled, isReconnecting, oscData);
  const update = UPDATE[updateStatus];

  const sections: SettingsSectionDef[] = [
    // The app's own switches first
    {
      id: "general",
      title: "General",
      Icon: GeneralIcon,
      body: GENERAL_TOGGLES.map(({ key, label, Icon, tooltip }) => (
        <SettingsRow key={key} icon={Icon} label={label} tip={tooltip}>
          <Switch
            size="small"
            aria-label={label}
            checked={general[key]}
            onCheckedChange={(on) => saveToggle(key, on)}
          />
        </SettingsRow>
      )),
    },
    {
      id: "toys",
      title: "Toys",
      Icon: ToysIcon,
      body: (
        <>
          <SettingsRow
            icon={MasterIntensityIcon}
            label="Intensity"
            tip={TOOLTIP.MasterIntensity}
            sub="every toy, before it's sent"
            keywords="master strength power"
          >
            <LevelSlider
              label="Intensity"
              value={intensity}
              onChange={setIntensity}
              onCommit={saveIntensity}
            />
          </SettingsRow>
          <SettingsRow
            icon={ScanLengthIcon}
            label="Scan time"
            tip={TOOLTIP.ScanLength}
            keywords="scan length look for toys search"
          >
            <Stepper
              label="Scan time"
              value={config.scan_length}
              options={scanLengthOptions(config.scan_length)}
              onChange={saveScanLength}
            />
          </SettingsRow>
          <SettingsRow
            icon={ScanOnDisconnectIcon}
            label="Rescan"
            tip={TOOLTIP.ScanOnDisconnect}
            keywords="scan on disconnect"
          >
            <Switch
              size="small"
              aria-label="Rescan"
              checked={general.scan_on_disconnect}
              onCheckedChange={(on) => saveToggle("scan_on_disconnect", on)}
            />
          </SettingsRow>
          {/* Frontend-only preference, saved on this device */}
          <SettingsRow
            icon={TurnOnWhenScanningIcon}
            label="Auto-on"
            tip={TOOLTIP.AutoEnableOnScan}
            keywords="turn on when scanning"
          >
            <Switch
              size="small"
              aria-label="Auto-on"
              checked={autoEnableOnScan}
              onCheckedChange={setAutoEnableOnScan}
            />
          </SettingsRow>
          {/* A new one after a reset, so nothing from before it lingers */}
          <ToyConnection key={resets} />
        </>
      ),
    },
    {
      id: "vrchat",
      title: "VRChat",
      Icon: VrchatIcon,
      body: (
        // Apply submits the manual addresses; nothing else submits
        <form onSubmit={applyConnection} className="contents">
          <SettingsRow
            icon={mode === "OscQuery" ? AutomaticIcon : ManualIcon}
            label="Connect"
            tip={TOOLTIP.OscMode}
            light={osc.light}
            lightTip={osc.text}
            // The data's state in words too: it's what tells you it works
            sub={osc.text}
            subTone={osc.light === "problem" ? "danger" : undefined}
            keywords="osc oscquery automatic manual"
          >
            <Segments
              label="Connect to VRChat"
              value={mode}
              disabled={isReconnecting}
              onChange={switchMode}
              options={[
                {
                  value: "OscQuery",
                  label: "Automatic",
                  Icon: AutomaticIcon,
                  tip: "VRChat finds Hedon (OSCQuery)",
                },
                {
                  value: "Manual",
                  label: "Manual",
                  Icon: ManualIcon,
                  tip: "Set the addresses yourself",
                },
              ]}
            />
          </SettingsRow>
          {mode === "OscQuery" ? (
            <OscQueryRows
              status={oscQueryStatus}
              onStatus={setOscQueryStatus}
              disabled={isReconnecting}
              port={config.networking.oscquery_port}
            />
          ) : (
            <>
              <SettingsRow
                icon={ListeningOnIcon}
                label="Listening"
                tip={TOOLTIP.OSC_Bind}
                keywords="listening on bind address port"
              >
                <AddressInput
                  name="Listening"
                  value={draft.bind}
                  onChange={(bind) => setDraft((d) => ({ ...d, bind }))}
                />
              </SettingsRow>
              <SettingsRow
                icon={SendingToIcon}
                label="Sending"
                tip={TOOLTIP.OSC_Remote}
                keywords="sending to remote address port"
              >
                <AddressInput
                  name="Sending"
                  value={draft.remote}
                  onChange={(remote) => setDraft((d) => ({ ...d, remote }))}
                />
              </SettingsRow>
              {connectionDirty && (
                <SettingsBlock keywords="apply revert address">
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="m-0"
                      disabled={isReconnecting}
                      onClick={() =>
                        setDraft({
                          bind: config.networking.bind,
                          remote: config.networking.remote,
                        })
                      }
                    >
                      Revert
                    </Button>
                    <Button
                      type="submit"
                      className="m-0"
                      disabled={isReconnecting}
                      {...(isEnabled
                        ? tipAttrs(
                            "Hedon reconnects when you apply. Toys stop briefly.",
                          )
                        : {})}
                    >
                      Apply
                    </Button>
                  </div>
                </SettingsBlock>
              )}
            </>
          )}
        </form>
      ),
    },
    ...(appExtensions.settingsSections ?? []).map(
      ({ id, title, Icon, Body }) => ({
        id,
        title,
        Icon: Icon ?? Puzzle,
        body: <Body />,
      }),
    ),
    {
      id: "appearance",
      title: "Appearance",
      Icon: AppearanceIcon,
      body: (
        <>
          <SettingsBlock keywords="theme colours colors look">
            <ThemePicker />
          </SettingsBlock>
          <SurfaceSettings />
        </>
      ),
    },
    {
      id: "troubleshooting",
      title: "Troubleshooting",
      Icon: TroubleshootingIcon,
      body: (
        <>
          <SettingsRow
            icon={ResetIcon}
            label="Reset VRChat OSC configs"
            tip="Deletes VRChat's saved avatar OSC files so they get regenerated."
            sub="if avatar parameters stop working"
          >
            <Button variant="danger" className="m-0" onClick={resetOsc}>
              {confirmReset ? "Click again" : "Reset"}
            </Button>
          </SettingsRow>
          <SettingsRow
            icon={ResetIcon}
            label="Reset Hedon settings"
            tip="Puts every setting on this page back to its default and turns Hedon off."
            sub="your toys' settings are kept"
            keywords="defaults"
          >
            <Button
              variant="danger"
              className="m-0"
              disabled={isReconnecting}
              onClick={resetSettings}
            >
              {confirmSettingsReset ? "Click again" : "Reset"}
            </Button>
          </SettingsRow>
          <SettingsRow
            icon={LogFilesIcon}
            label="Logs"
            tip={
              "Attach Hedon.log to bug reports (Hedon.old.log is the session before).\nYour home folder, computer name, IP and Bluetooth addresses and VRChat IDs are left out."
            }
            keywords="logs bug report"
          >
            <Button
              variant="secondary"
              className="m-0 inline-flex items-center gap-1.5"
              onClick={openLogFolder}
            >
              <FolderOpen className="h-4 w-4" />
              Open folder
            </Button>
          </SettingsRow>
        </>
      ),
    },
    {
      id: "about",
      title: "About",
      Icon: AboutIcon,
      body: (
        <>
          <SettingsRow
            icon={AboutIcon}
            label={appName}
            sub={`Version ${version || "…"}`}
            light={updateStatus === "off" ? undefined : update.light}
            lightTip={update.text}
            keywords="version update"
          >
            {canUpdate ? (
              <UpdateButton enabled={canUpdate} />
            ) : (
              updateStatus !== "off" && (
                <span className="text-xs text-theme-muted">{update.text}</span>
              )
            )}
          </SettingsRow>
          <LicensesRow />
          {appExtensions.About && (
            <SettingsBlock keywords="version">
              <appExtensions.About />
            </SettingsBlock>
          )}
        </>
      ),
    },
  ];

  return (
    <SettingsPage title="Settings" Icon={SettingsIcon} sections={sections} />
  );
}
