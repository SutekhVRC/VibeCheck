import PanelEars from "@/theme/PanelEars";
import { useTheme } from "@/theme/ThemeProvider";
import { FeVCToy } from "@bindings/FeVCToy";
import { useEffect, useState } from "react";
import "./App.css";
import HoverTips from "./components/HoverTips";
import LiveMark from "./components/LiveMark";
import OscDataBanner from "./components/OscDataBanner";
import WindowBar from "./components/WindowBar";
import { useCoreEventContext } from "./context/CoreEvents";
import { appExtensions } from "./extensions";
import Config from "./features/Config";
import Diagnostics from "./features/Diagnostics";
import EmptyState from "./features/EmptyState";
import Sidebar from "./features/Sidebar";
import StatusBar from "./features/StatusBar";
import Toy from "./features/Toy";
import { toyKey, useToys } from "./hooks/useToys";
import { useUpdate } from "./hooks/useUpdate";
import { useVersion } from "./hooks/useVersion";
import { cn } from "./lib/utils";
import { followSavedFrame, useWindowFrame } from "./lib/windowFrame";

type Selection =
  | ToySelection
  | ConfigSelection
  | DiagnosticsSelection
  | ExtensionSelection
  | null;

type ToySelection = {
  type: "Toy";
  toyKey: string;
};

type ConfigSelection = {
  type: "Config";
};

type DiagnosticsSelection = {
  type: "Diagnostics";
};

/** A page an extension adds (src/extensions) */
type ExtensionSelection = {
  type: "Extension";
  id: string;
  /** One of the page's items (ExtensionItem), or null for the page itself */
  item: string | null;
};

const extensionPages = appExtensions.pages ?? [];

export default function App() {
  const [selection, setSelection] = useState<Selection>(null);
  const { toys, hasOnlineToys, removeOfflineToy } = useToys();
  const toy =
    selection?.type == "Toy" && selection.toyKey in toys
      ? toys[selection.toyKey]
      : null;
  const toysList = Object.values(toys);
  const frame = useWindowFrame();
  const ownFrame = frame === "hedon";
  // A theme's ears stand above the panel, so only in the system's frame:
  // in Hedon's own the panel is the window, with no room above it
  const themeEars = useTheme().theme.decorations.ears;
  const showEars = !ownFrame && themeEars !== "none";
  const {
    isEnabled,
    isScanning,
    toggleIsEnabled,
    config,
    refreshConfig,
    saveConfig,
  } = useCoreEventContext();
  // A newly saved frame shows now where it can (lib/windowFrame.ts)
  const savedFrame = config?.window_frame;
  useEffect(() => {
    if (savedFrame) followSavedFrame(savedFrame);
  }, [savedFrame]);
  // Sidebar collapsed to an icon bar; saved in Config.json
  const sidebarCollapsed = config?.sidebar_collapsed ?? false;
  function toggleSidebar() {
    saveConfig({ sidebar_collapsed: !sidebarCollapsed });
  }
  const { canUpdate, updateStatus } = useUpdate();
  const { version, appName } = useVersion();

  async function disableOnPortChange() {
    if (isEnabled) {
      await toggleIsEnabled();
    }
  }

  if (
    selection?.type == "Toy" &&
    !toysList.some((t) => toyKey(t) == selection.toyKey)
  )
    setSelection(null); // selection is no longer valid

  const extensionPage =
    selection?.type == "Extension"
      ? extensionPages.find((p) => p.id == selection.id)
      : undefined;

  const mainPanel =
    extensionPage != null && selection?.type == "Extension" ? (
      <extensionPage.Page
        item={selection.item}
        toys={toysList}
        open={(item) =>
          setSelection({ type: "Extension", id: selection.id, item })
        }
      />
    ) : selection?.type == "Toy" && toy != null ? (
      <Toy toy={toy} onRemove={removeOfflineToy} />
    ) : selection?.type == "Config" && config != null ? (
      <Config
        config={config}
        refreshConfig={refreshConfig}
        canUpdate={canUpdate}
        updateStatus={updateStatus}
        version={version}
        appName={appName}
        disableOnPortChange={disableOnPortChange}
      />
    ) : selection?.type == "Diagnostics" ? (
      <Diagnostics toys={toysList} />
    ) : !hasOnlineToys ? (
      <EmptyState />
    ) : (
      // Toys online and nothing picked: just the mark, alive
      <div className="flex w-full items-center justify-center">
        <LiveMark
          state={!isEnabled ? "off" : isScanning ? "scanning" : "on"}
          className="h-32 w-32"
        />
      </div>
    );

  function setToy(toy: FeVCToy) {
    const newKey = toyKey(toy);
    if (selection?.type == "Toy" && selection.toyKey == newKey) return;
    setSelection({
      type: "Toy",
      toyKey: newKey,
    });
  }

  function setConfig() {
    if (selection?.type == "Config") setSelection(null);
    else setSelection({ type: "Config" });
  }

  function setExtensionPage(id: string, item: string | null = null) {
    if (
      selection?.type == "Extension" &&
      selection.id == id &&
      selection.item == item
    )
      setSelection(null);
    else setSelection({ type: "Extension", id, item });
  }

  function setDiagnostics() {
    if (selection?.type == "Diagnostics") setSelection(null);
    else setSelection({ type: "Diagnostics" });
  }

  return (
    <div
      // Hedon's own frame: the panel is the window, edge to edge. The
      // system's: a small even gap inside its border, and room at the top
      // for a theme's ears
      className={cn(
        "flex h-screen w-full flex-col",
        !ownFrame && "p-1.5",
        showEars && "pt-5",
      )}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Themed hover tips for every data-tip in the window */}
      <HoverTips />
      {/* One frame for the whole window: the sidebar and the page side by
          side, the status bar along the bottom. A theme's ears sit on it */}
      <div
        className={cn(
          "theme-panel flex min-h-0 flex-1 flex-col",
          showEars && "theme-ears",
          ownFrame ? "rounded-none" : "rounded-[10px]",
        )}
      >
        {showEars && <PanelEars />}
        {/* The grid fills the window height; its single row is capped to that
            height so tall content scrolls inside the panels instead of
            stretching past the bottom of the window */}
        <div
          className={cn(
            "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] [transition:grid-template-columns_250ms_ease]",
            sidebarCollapsed
              ? "grid-cols-[4.5rem,_minmax(0,1fr)]"
              : "grid-cols-[15rem,_minmax(0,1fr)]",
          )}
        >
          <Sidebar
            toys={toysList}
            selectedToyKey={selection?.type == "Toy" ? selection.toyKey : null}
            configSelected={selection?.type == "Config"}
            onSelectToy={setToy}
            onToggleConfig={setConfig}
            diagnosticsSelected={selection?.type == "Diagnostics"}
            onToggleDiagnostics={setDiagnostics}
            extensionPages={extensionPages}
            selectedExtension={
              selection?.type == "Extension" ? selection : null
            }
            onToggleExtensionPage={setExtensionPage}
            canUpdate={canUpdate}
            version={version}
            collapsed={sidebarCollapsed}
            onToggleCollapsed={toggleSidebar}
          />
          <div className="flex min-h-0 min-w-0 flex-col">
            {ownFrame && <WindowBar />}
            {/* Close under the window keys in Hedon's own frame */}
            <div
              className={cn(
                "flex min-h-0 flex-1 flex-col gap-3 p-4",
                ownFrame && "pt-0",
              )}
            >
              <OscDataBanner
                onOpenSettings={
                  selection?.type == "Config" ? undefined : setConfig
                }
              />
              <div className="flex min-h-0 flex-1">{mainPanel}</div>
            </div>
          </div>
        </div>
        <StatusBar
          toys={toysList}
          version={version}
          appName={appName}
          canUpdate={canUpdate}
          nav={{
            openPage: (id, item = null) =>
              setSelection({ type: "Extension", id, item }),
            openSettings: () => setSelection({ type: "Config" }),
          }}
        />
      </div>
    </div>
  );
}
