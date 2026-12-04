import { errorCode, errorText } from "@/lib/errors";
import { trackSave } from "@/lib/saveStatus";
import type { FeConfigEvent } from "@bindings/FeConfigEvent";
import type { FeCoreEvent } from "@bindings/FeCoreEvent";
import type { FeOscData } from "@bindings/FeOscData";
import type { FeOscQueryStatus } from "@bindings/FeOscQueryStatus";
import type { FeSafetyEvent } from "@bindings/FeSafetyEvent";
import { FeStateEvent } from "@bindings/FeStateEvent";
import type { FeVibeCheckConfig } from "@bindings/FeVibeCheckConfig";
import type { FrontendError } from "@bindings/FrontendError";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { INVOKE, LISTEN } from "../data/constants";
import { assertExhaustive } from "../utils";

/**
 * How long to wait before turning on again after a connection change, when
 * the port isn't free yet (the old connection may still be letting go of it)
 */
const REBIND_RETRIES_MS = [250, 500, 1000];

/** How long to wait for automatic mode to start advertising VibeCheck */
const ADVERTISE_WAIT_MS = 5000;
const ADVERTISE_POLL_MS = 200;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type CoreEventContextProps = {
  isScanning: boolean;
  isEnabled: boolean;
  toggleIsEnabled: () => Promise<void>;
  /** The connection settings are being changed (changeConnection) */
  isReconnecting: boolean;
  /**
   * Changes the connection settings with `save`. If VibeCheck is on, it's
   * reconnected with the new settings. Throws if `save` fails; returns
   * whether VibeCheck is on afterwards.
   */
  changeConnection: (save: () => Promise<void>) => Promise<boolean>;
  toggleScan: () => Promise<void>;
  config: FeVibeCheckConfig | undefined;
  /** False until the first attempt to load the config has finished */
  configLoaded: boolean;
  refreshConfig: () => Promise<void>;
  /**
   * Changes some config settings and saves them to Config.json. The change
   * shows straight away and is undone if saving fails.
   */
  saveConfig: (changes: Partial<FeVibeCheckConfig>) => Promise<void>;
  /** Turn the app on automatically when the scan button is pressed */
  autoEnableOnScan: boolean;
  setAutoEnableOnScan: (value: boolean) => void;
  /** Panic stop: every toy stopped until resumed */
  isPanicked: boolean;
  panicStop: () => Promise<void>;
  resumeFromPanic: () => Promise<void>;
  /** Whether VRChat's OSC data reaches VibeCheck */
  oscData: FeOscData;
};

const CoreEventContext = createContext<CoreEventContextProps>({
  isScanning: false,
  isEnabled: false,
  toggleIsEnabled: () => new Promise(() => null),
  isReconnecting: false,
  changeConnection: () => new Promise(() => null),
  toggleScan: () => new Promise(() => null),
  config: undefined,
  configLoaded: false,
  refreshConfig: () => new Promise(() => null),
  saveConfig: () => new Promise(() => null),
  autoEnableOnScan: false,
  setAutoEnableOnScan: () => null,
  isPanicked: false,
  panicStop: () => new Promise(() => null),
  resumeFromPanic: () => new Promise(() => null),
  oscData: "Off",
});

export function useCoreEventContext() {
  const context = useContext(CoreEventContext);
  if (!context) {
    throw new Error("useCoreEventContext not within context provider");
  }
  return context;
}

export function CoreEventProvider({ children }: { children: React.ReactNode }) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  // The connection change under way, and whether VibeCheck should be on once
  // it's done. Refs, so event listeners see the current ones.
  const reconnecting = useRef<Promise<boolean> | null>(null);
  const wantOn = useRef(false);
  // Also changed by the hotkey and OSC API, so the backend's events are the
  // source of truth; the invokes below don't set it themselves
  const [isPanicked, setIsPanicked] = useState(false);
  const [oscData, setOscData] = useState<FeOscData>("Off");
  const [config, setConfigState] = useState<FeVibeCheckConfig | undefined>(
    undefined,
  );
  const [configLoaded, setConfigLoaded] = useState(false);
  // The latest config, for saves that start before a re-render
  const configRef = useRef<FeVibeCheckConfig | undefined>(undefined);

  function setConfig(next: FeVibeCheckConfig | undefined) {
    configRef.current = next;
    setConfigState(next);
  }

  async function saveConfig(changes: Partial<FeVibeCheckConfig>) {
    const previous = configRef.current;
    if (!previous) return;
    const next = { ...previous, ...changes };
    setConfig(next);
    try {
      await trackSave(invoke(INVOKE.SET_CONFIG, { feVcConfig: next }));
    } catch (e) {
      setConfig(previous);
      toast.error(`Could not save settings!\n${errorText(e)}`);
    }
  }

  // Saved in Config.json, so it survives updates
  const autoEnableOnScan = config?.auto_enable_on_scan ?? false;
  function setAutoEnableOnScan(value: boolean) {
    saveConfig({ auto_enable_on_scan: value });
  }

  /** Turns the app on; returns whether it worked */
  async function enable() {
    if (reconnecting.current) {
      wantOn.current = true;
      return reconnecting.current.catch(() => false);
    }
    try {
      await invoke(INVOKE.ENABLE);
      setIsEnabled(true);
      return true;
    } catch (e) {
      toast.error(`Could not enable!\n${errorText(e)}`);
      return false;
    }
  }

  async function stopScanAndDisable() {
    if (reconnecting.current) {
      wantOn.current = false;
      return;
    }
    try {
      await stopScan();
      await invoke(INVOKE.DISABLE);
      setIsEnabled(false);
    } catch (e) {
      toast.error(`Could not disable!\n${errorText(e)}`);
    }
  }

  async function toggleIsEnabled() {
    if (isEnabled) {
      await stopScanAndDisable();
    } else {
      await enable();
    }
  }

  /** Turns on after a connection change, once the new port is free */
  async function enableAgain() {
    for (const wait of [...REBIND_RETRIES_MS, null]) {
      try {
        await invoke(INVOKE.ENABLE);
        return;
      } catch (e) {
        if (wait === null || errorCode(e) !== "EnableBindFailure") throw e;
        await sleep(wait);
      }
    }
  }

  /** Automatic mode: waits until VibeCheck is advertised, or can't be */
  async function waitForAdvertising() {
    const deadline = Date.now() + ADVERTISE_WAIT_MS;
    while (Date.now() < deadline) {
      const status = await invoke<FeOscQueryStatus>(
        INVOKE.GET_OSCQUERY_STATUS,
      ).catch(() => null);
      if (status?.advertising != null || status?.error != null) return;
      await sleep(ADVERTISE_POLL_MS);
    }
  }

  async function reconnect(save: () => Promise<void>) {
    const scanning = isScanning;
    wantOn.current = isEnabled;
    let on = false;
    if (isEnabled) {
      await invoke(INVOKE.DISABLE); // Also stops scanning
      setIsScanning(false);
    }
    try {
      await save();
    } finally {
      // Also when saving failed: back on with the old settings
      if (wantOn.current) {
        try {
          await enableAgain();
          on = true;
        } catch (e) {
          wantOn.current = false;
          toast.error(`Could not turn VibeCheck back on!\n${errorText(e)}`);
        }
      }
      if (configRef.current?.networking.mode === "OscQuery") {
        await waitForAdvertising();
      }
      // Turned on or off (e.g. from the tray) while it was reconnecting
      if (on !== wantOn.current) {
        try {
          await invoke(on ? INVOKE.DISABLE : INVOKE.ENABLE);
          on = !on;
        } catch (e) {
          toast.error(errorText(e));
        }
      }
      setIsEnabled(on);
    }
    if (on && scanning) {
      await invoke(INVOKE.START_SCAN)
        .then(() => setIsScanning(true))
        .catch(() => null); // Can be started again by hand
    }
    return on;
  }

  async function changeConnection(save: () => Promise<void>) {
    if (reconnecting.current) return reconnecting.current;
    const change = reconnect(save);
    reconnecting.current = change;
    setIsReconnecting(true);
    try {
      return await change;
    } finally {
      reconnecting.current = null;
      setIsReconnecting(false);
    }
  }

  async function startScan() {
    // Starting a scan while VibeCheck is briefly off would start listening
    await reconnecting.current?.catch(() => null);
    try {
      await invoke(INVOKE.START_SCAN);
      setIsScanning(true);
    } catch (e) {
      toast.error(`Could not start scan!\n${errorText(e)}`);
    }
  }

  // Used when VRChat asks VibeCheck to turn on and scan (avatar parameter)
  async function enableAndStartScan() {
    if (await enable()) await startScan();
  }

  async function stopScan() {
    try {
      await invoke(INVOKE.STOP_SCAN);
      setIsScanning(false);
    } catch (e) {
      toast.error(`Could not stop scan!\n${errorText(e)}`);
    }
  }

  async function toggleScan() {
    if (isScanning) {
      await stopScan();
    } else if (isEnabled) {
      await startScan();
    } else if (autoEnableOnScan) {
      await enableAndStartScan();
    } else {
      // The backend would start scanning even while the app is off, so
      // don't scan until VibeCheck has been turned on.
      toast.info(
        "Turn on VibeCheck first\nOr switch on \u201cTurn on when scanning\u201d in Settings",
      );
    }
  }

  // The backend stops scans after the configured scan length and sends a
  // Scan Stop event (handleCoreEvent), so there's no timer here

  function handleStateEvent(payload: FeStateEvent) {
    switch (payload) {
      case "Disable":
        stopScanAndDisable();
        break;
      case "EnableAndScan":
        enableAndStartScan();
        break;
      // From the tray menu
      case "Enable":
        enable();
        break;
      case "Scan":
        startScan();
        break;
      default:
        assertExhaustive(payload);
    }
  }

  function handleSafetyEvent(payload: FeSafetyEvent) {
    switch (payload) {
      case "Panicked":
        setIsPanicked(true);
        break;
      case "Resumed":
        setIsPanicked(false);
        break;
      default:
        assertExhaustive(payload);
    }
  }

  async function panicStop() {
    try {
      await invoke(INVOKE.PANIC_STOP);
    } catch (e) {
      toast.error(`Could not stop toys!\n${errorText(e)}`);
    }
  }

  async function resumeFromPanic() {
    try {
      await invoke(INVOKE.PANIC_RESUME);
    } catch (e) {
      toast.error(`Could not resume!\n${errorText(e)}`);
    }
  }

  function handleConfigEvent(payload: FeConfigEvent) {
    switch (payload) {
      // Changed outside the window (e.g. master intensity from elsewhere)
      case "Changed":
        refreshConfig();
        break;
      default:
        assertExhaustive(payload);
    }
  }

  function handleCoreEvent(payload: FeCoreEvent) {
    switch (payload.kind) {
      case "Scan":
        setIsScanning(payload.data == "Start");
        break;
      case "State":
        handleStateEvent(payload.data);
        break;
      case "Safety":
        handleSafetyEvent(payload.data);
        break;
      case "Config":
        handleConfigEvent(payload.data);
        break;
      case "OscData":
        setOscData(payload.data);
        break;
      default:
        assertExhaustive(payload);
    }
  }

  useEffect(() => {
    const unlistenPromise = listen<FeCoreEvent>(LISTEN.CORE_EVENT, (event) =>
      handleCoreEvent(event.payload),
    );

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  // Errors reported by the backend's error signal handler
  useEffect(() => {
    const unlistenPromise = listen<FrontendError>(LISTEN.ERROR, (event) => {
      const payload = event.payload;
      switch (payload.kind) {
        case "Error":
          toast.error(payload.data);
          break;
        case "Warning":
          toast.warning(payload.data);
          break;
        case "Info":
          toast.info(payload.data);
          break;
        default:
          assertExhaustive(payload);
      }
    });

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  async function refreshConfig() {
    try {
      const config = await invoke<FeVibeCheckConfig>(INVOKE.GET_CONFIG);
      setConfig(config);
    } catch {
      setConfig(undefined);
    }
  }

  useEffect(() => {
    async function getConfig() {
      try {
        const config = await invoke<FeVibeCheckConfig>(INVOKE.GET_CONFIG);
        setConfig(config);
      } catch {
        setConfig(undefined);
      } finally {
        setConfigLoaded(true);
      }
    }
    getConfig();
  }, []);

  // A panic may have happened before this window loaded
  useEffect(() => {
    invoke<boolean>(INVOKE.GET_PANIC_STATE)
      .then(setIsPanicked)
      .catch(() => null);
  }, []);

  // OSC may have been arriving (or not) before this window loaded
  useEffect(() => {
    invoke<FeOscQueryStatus>(INVOKE.GET_OSCQUERY_STATUS)
      .then((status) => setOscData(status.data))
      .catch(() => null);
  }, []);

  return (
    <CoreEventContext.Provider
      value={{
        isScanning,
        isEnabled,
        toggleIsEnabled,
        isReconnecting,
        changeConnection,
        toggleScan,
        config,
        configLoaded,
        refreshConfig,
        saveConfig,
        autoEnableOnScan,
        setAutoEnableOnScan,
        isPanicked,
        panicStop,
        resumeFromPanic,
        oscData: isEnabled ? oscData : "Off",
      }}
    >
      {children}
    </CoreEventContext.Provider>
  );
}
