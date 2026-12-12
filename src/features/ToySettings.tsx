import { NumberStepper } from "@/components/Controls";
import { AnatomyIcon, OscDataIcon, UpdateRateIcon } from "@/components/icons";
import { SettingsRow } from "@/components/SettingsPage";
import type { FeVCToy } from "@bindings/FeVCToy";
import { useEffect, useState } from "react";
import { TOOLTIP } from "../data/constants";
import { ToyAnatomyArray } from "../data/stringArrayTypes";
import { handleToyAlter } from "../hooks/useToys";
import { Select } from "../layout/Select";
import Switch from "../layout/Switch";

/** Toy-wide settings, as rows (the toy page's Toy settings) */
export default function ToySettings({ toy }: { toy: FeVCToy }) {
  const BT_UPDATE_DEFAULT = 20;
  const BT_UPDATE_MIN = 1;
  const BT_UPDATE_MAX = 20;

  function clampUpdateRate(rate: number) {
    return Math.min(BT_UPDATE_MAX, Math.max(BT_UPDATE_MIN, rate));
  }

  function parseUpdateRate(rate: bigint) {
    const numericRate = Number(rate);
    if (!Number.isFinite(numericRate)) return BT_UPDATE_DEFAULT;
    return clampUpdateRate(numericRate);
  }

  const [btUpdateRate, setBtUpdateRate] = useState(
    parseUpdateRate(toy.bt_update_rate),
  );

  useEffect(() => {
    setBtUpdateRate(parseUpdateRate(toy.bt_update_rate));
  }, [toy.bt_update_rate, toy.toy_id, toy.sub_id]);

  function handleBtUpdateRateCommit(value?: number) {
    const nextRate = clampUpdateRate(value ?? BT_UPDATE_DEFAULT);
    setBtUpdateRate(nextRate);
    handleToyAlter({ ...toy, bt_update_rate: BigInt(nextRate) });
  }

  return (
    <>
      <SettingsRow icon={OscDataIcon} label="OSC data" tip={TOOLTIP.OSC_Data}>
        <Switch
          size="small"
          aria-label="OSC data"
          checked={toy.osc_data}
          onCheckedChange={(checked) =>
            handleToyAlter({ ...toy, osc_data: checked })
          }
        />
      </SettingsRow>
      <SettingsRow icon={AnatomyIcon} label="Anatomy" tip={TOOLTIP.Anatomy}>
        <Select
          name="Anatomy"
          className="w-auto min-w-[8rem]"
          value={toy.toy_anatomy}
          onValueChange={(anatomy) =>
            handleToyAlter({ ...toy, toy_anatomy: anatomy })
          }
          options={ToyAnatomyArray}
          labelOf={(a) => (a === "NA" ? "Not set" : a)}
        />
      </SettingsRow>
      <SettingsRow
        icon={UpdateRateIcon}
        label="Update rate"
        tip={TOOLTIP.ToyUpdateRate}
        keywords="bluetooth hz"
      >
        <NumberStepper
          label="Update rate"
          value={btUpdateRate}
          min={BT_UPDATE_MIN}
          max={BT_UPDATE_MAX}
          step={1}
          suffix=" Hz"
          onCommit={handleBtUpdateRateCommit}
        />
      </SettingsRow>
    </>
  );
}
