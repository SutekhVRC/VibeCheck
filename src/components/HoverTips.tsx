import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Hover tips in the app's theme, for the whole window. The system's own
 * tooltips (the `title` attribute) are a plain light box that ignores the
 * theme, so elements carry their tip in attributes instead, read by one
 * listener (there can be many small icons, too many for a tooltip
 * component each):
 * - `data-tip`: the text (a line break starts a new paragraph);
 * - `data-tip-title`: an optional bold first line;
 * - `data-tip-hint`: an optional muted last line (e.g. what a click does);
 * - `data-tip-side`: "top" (default), "bottom" or "right".
 * `tipAttrs()` builds them. The innermost element with a tip wins. A tip
 * shows after a short rest, and goes away on a press, a scroll or a key.
 */

/** How long the pointer rests before a tip shows */
const DELAY_MS = 450;
/** Room kept between the tip and the element or the window's edge */
const GAP = 8;

type Side = "top" | "bottom" | "right";

type Tip = {
  title?: string;
  text: string;
  hint?: string;
  side: Side;
  rect: DOMRect;
};

/** The attributes that give an element a hover tip */
export function tipAttrs(
  text: string,
  options: { title?: string; hint?: string; side?: Side } = {},
) {
  return {
    "data-tip": text,
    ...(options.title ? { "data-tip-title": options.title } : {}),
    ...(options.hint ? { "data-tip-hint": options.hint } : {}),
    ...(options.side ? { "data-tip-side": options.side } : {}),
  };
}

export default function HoverTips() {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    let current: Element | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const target = e.target as Element | null;
      const el = target?.closest?.("[data-tip]") ?? null;
      if (el === current) return;
      window.clearTimeout(timer);
      setTip(null);
      current = el;
      // Not while dragging something
      if (!el || e.buttons !== 0) return;
      timer = window.setTimeout(() => {
        if (current !== el || !el.isConnected) return;
        const text = el.getAttribute("data-tip");
        if (!text) return;
        const side = el.getAttribute("data-tip-side");
        setTip({
          text,
          title: el.getAttribute("data-tip-title") ?? undefined,
          hint: el.getAttribute("data-tip-hint") ?? undefined,
          side: side === "bottom" || side === "right" ? side : "top",
          rect: el.getBoundingClientRect(),
        });
      }, DELAY_MS);
    };
    const leaveWindow = (e: PointerEvent) => {
      if (!e.relatedTarget) hide();
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", leaveWindow);
    // Capture: some parts of the page stop events from reaching the document
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("wheel", hide, { capture: true, passive: true });
    document.addEventListener("keydown", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", leaveWindow);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("wheel", hide, true);
      document.removeEventListener("keydown", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, []);

  return tip ? createPortal(<TipBox tip={tip} />, document.body) : null;
}

function TipBox({ tip }: { tip: Tip }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  // Placed once its size is known, on its side of the element, inside the
  // window (flipped to the other side when there's no room)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const r = tip.rect;
    const inside = (v: number, size: number, limit: number) =>
      Math.min(Math.max(GAP, v), limit - size - GAP);
    if (tip.side === "right") {
      const right = r.right + GAP;
      const left =
        right + width + GAP <= window.innerWidth ? right : r.left - width - GAP;
      setAt({
        left,
        top: inside(
          r.top + r.height / 2 - height / 2,
          height,
          window.innerHeight,
        ),
      });
      return;
    }
    const above = r.top - height - GAP;
    const below = r.bottom + GAP;
    const top =
      tip.side === "bottom"
        ? below + height + GAP <= window.innerHeight
          ? below
          : above
        : above >= GAP
          ? above
          : below;
    setAt({
      left: inside(r.left + r.width / 2 - width / 2, width, window.innerWidth),
      top: inside(top, height, window.innerHeight),
    });
  }, [tip]);

  return (
    <div
      ref={box}
      role="tooltip"
      className="pointer-events-none fixed z-[60] max-w-xs rounded-xl border border-theme-border bg-theme-raised px-3 py-2 text-left text-xs leading-relaxed text-theme-text shadow-theme-tooltip"
      style={
        at
          ? { left: at.left, top: at.top }
          : { left: 0, top: 0, visibility: "hidden" }
      }
    >
      {tip.title && (
        <div className="mb-0.5 text-sm font-semibold text-theme-text">
          {tip.title}
        </div>
      )}
      {tip.text.split("\n").map((line, i) => (
        <p key={i} className={i > 0 ? "mt-1" : undefined}>
          {line}
        </p>
      ))}
      {tip.hint && (
        <p className="mt-1.5 border-t border-theme-border/60 pt-1.5 text-theme-muted">
          {tip.hint}
        </p>
      )}
    </div>
  );
}
