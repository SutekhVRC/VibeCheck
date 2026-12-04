import type { FeDiagnostics } from "@bindings/FeDiagnostics";
import type { FeVCToy } from "@bindings/FeVCToy";
import type { FeVCToyFeature } from "@bindings/FeVCToyFeature";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { INVOKE, LISTEN } from "../data/constants";

/*
 * Live values for the toy page, from the diagnostics feed (the backend
 * sends it about 10 times a second while something asks for it and
 * VibeCheck is on): what VRChat last sent for each parameter, and the
 * level each motor was last sent (before master intensity).
 */

/** The OSC input's module id (src-tauri toy_graph.rs OSC_MODULE) */
const OSC_MODULE = "osc";

export type LiveValues = {
  /** By OSC address, e.g. /avatar/parameters/Boop */
  params: Map<string, number>;
  /** By motor, see `motorId` */
  motors: Map<string, number>;
};

const EMPTY: LiveValues = { params: new Map(), motors: new Map() };

/**
 * A motor's id in the feed, e.g. `toy:lovense_lush:0/Vibrator_0` (src-tauri
 * toy_output.rs toy_module and feature_port_name)
 */
export function motorId(toy: FeVCToy, feature: FeVCToyFeature) {
  const module = `toy:${toy.toy_name.replaceAll(" ", "_").toLowerCase()}:${toy.sub_id}`;
  return `${module}/${feature.feature_type}_${feature.feature_index}`;
}

export function useLiveValues(): LiveValues {
  const [values, setValues] = useState<LiveValues>(EMPTY);

  useEffect(() => {
    let params = new Map<string, number>();
    const unlisten = listen<FeDiagnostics>(LISTEN.DIAGNOSTICS, (e) => {
      const batch = e.payload;
      if (batch.reset) params = new Map();
      for (const s of batch.signals) {
        if (s.module === OSC_MODULE) params.set(s.port, s.value);
      }
      // A motor's level: the strongest of what its chains last sent
      const motors = new Map<string, number>();
      for (const toy of batch.toys) {
        for (const sent of toy.sent) {
          if (sent.value == null) continue;
          motors.set(
            sent.motor,
            Math.max(motors.get(sent.motor) ?? 0, sent.value),
          );
        }
      }
      setValues({ params: new Map(params), motors });
    });
    invoke(INVOKE.SET_DIAGNOSTICS_ENABLED, { enabled: true }).catch(() => {});
    return () => {
      invoke(INVOKE.SET_DIAGNOSTICS_ENABLED, { enabled: false }).catch(
        () => {},
      );
      unlisten.then((u) => u());
    };
  }, []);

  return values;
}
