import { BackgroundArtIcon, SeeThroughIcon } from "@/components/icons";
import { useEffect, useState } from "react";
import { LevelSlider } from "../components/Controls";
import { SettingsRow } from "../components/SettingsPage";
import { useCoreEventContext } from "../context/CoreEvents";
import { applySurfaces } from "../theme/ThemeProvider";

/** Panels at full see-through are this solid (the config's lowest) */
const MOST_SEE_THROUGH = 0.4;

/** Slider position (0 solid, 1 most see-through) from panel opacity */
const seeThroughOf = (opacity: number) =>
  Math.min(1, Math.max(0, (1 - opacity) / (1 - MOST_SEE_THROUGH)));
const opacityOf = (seeThrough: number) =>
  1 - seeThrough * (1 - MOST_SEE_THROUGH);

/*
 * Settings > Appearance: how see-through the panels are, and how strongly
 * the theme's background art shows behind them. Shown live while dragging
 * (applySurfaces), saved in Config.json when let go.
 */
export default function SurfaceSettings() {
  const { config, saveConfig } = useCoreEventContext();
  const savedSeeThrough = seeThroughOf(config?.panel_opacity ?? 1);
  const savedArt = config?.background_art ?? 0;
  const [seeThrough, setSeeThrough] = useState(savedSeeThrough);
  const [art, setArt] = useState(savedArt);
  // Follows the saved values (a reset, or a failed save going back)
  useEffect(() => setSeeThrough(savedSeeThrough), [savedSeeThrough]);
  useEffect(() => setArt(savedArt), [savedArt]);

  return (
    <>
      <SettingsRow
        icon={SeeThroughIcon}
        label="See-through"
        tip="How much of the background shows through the panels. Menus and pop-ups stay solid."
        sub="the panels"
        keywords="transparency transparent opacity glass background"
      >
        <LevelSlider
          label="See-through"
          value={seeThrough}
          onChange={(v) => {
            setSeeThrough(v);
            applySurfaces(opacityOf(v), art);
          }}
          onCommit={(v) => saveConfig({ panel_opacity: opacityOf(v) })}
        />
      </SettingsRow>
      <SettingsRow
        icon={BackgroundArtIcon}
        label="Background art"
        tip="The theme's pattern, large and in its colours, behind the panels. Best with See-through turned up."
        keywords="wallpaper pattern background glow"
      >
        <LevelSlider
          label="Background art"
          value={art}
          onChange={(v) => {
            setArt(v);
            applySurfaces(opacityOf(seeThrough), v);
          }}
          onCommit={(v) => saveConfig({ background_art: v })}
        />
      </SettingsRow>
    </>
  );
}
