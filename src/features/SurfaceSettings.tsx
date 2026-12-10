import {
  BackgroundArtIcon,
  SeeThroughIcon,
  WindowFrameIcon,
} from "@/components/icons";
import Button from "@/layout/Button";
import {
  frameNeedsRestart,
  useWindowFrame,
  type WindowFrame,
} from "@/lib/windowFrame";
import { relaunch } from "@tauri-apps/plugin-process";
import { useEffect, useState } from "react";
import { LevelSlider, Segments } from "../components/Controls";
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
 * Settings > Appearance: the window's frame (Hedon's own or the system's,
 * lib/windowFrame.ts; saved in Config.json), how see-through the panels are, and how strongly
 * the theme's background art shows behind them. The surfaces are shown
 * live while dragging (applySurfaces), saved in Config.json when let go.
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
  // The window's frame now, and the one chosen (they differ on Linux until
  // a restart, lib/windowFrame.ts)
  const frame = useWindowFrame();
  const savedFrame = config?.window_frame ?? frame;
  const restartToApply = frameNeedsRestart && savedFrame !== frame;

  return (
    <>
      <SettingsRow
        icon={WindowFrameIcon}
        label="Window frame"
        tip="Hedon's own frame, with its own title strip and window buttons, or your system's title bar and border."
        keywords="title bar border decorations window manager"
        sub={restartToApply ? "shows when Hedon restarts" : undefined}
      >
        {/* Restart sits beside the choice it applies */}
        <div className="flex items-center gap-2">
          {restartToApply && (
            <Button className="m-0" onClick={() => void relaunch()}>
              Restart
            </Button>
          )}
          <Segments<WindowFrame>
            label="Window frame"
            value={savedFrame}
            onChange={(window_frame) => saveConfig({ window_frame })}
            options={[
              { value: "hedon", label: "Hedon" },
              { value: "system", label: "System" },
            ]}
          />
        </div>
      </SettingsRow>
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
