import { LicensesIcon } from "@/components/icons";
import { useState } from "react";
import { SettingsRow } from "../components/SettingsPage";
import Button from "../layout/Button";

/** Settings → About: the open-source software in this build and its licenses
 * (public/third-party-licenses.txt, written by scripts/licenses.mjs) */
export default function LicensesRow() {
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function toggle() {
    if (!open && text === null) {
      try {
        const res = await fetch("/third-party-licenses.txt");
        setText(
          res.ok
            ? await res.text()
            : "The license list is made when Hedon is built for release.",
        );
      } catch {
        setText("The license list couldn't be loaded.");
      }
    }
    setOpen(!open);
  }

  return (
    <SettingsRow
      icon={LicensesIcon}
      label="Open-source licenses"
      sub="the software Hedon is built with"
      keywords="licenses legal credits third party open source"
      below={
        open &&
        text !== null && (
          <pre className="mt-2 max-h-96 select-text overflow-auto whitespace-pre-wrap rounded-md bg-theme-surface/60 p-3 font-mono text-[11px] leading-snug text-theme-muted">
            {text}
          </pre>
        )
      }
    >
      <Button variant="secondary" className="m-0" onClick={toggle}>
        {open ? "Hide" : "Show"}
      </Button>
    </SettingsRow>
  );
}
