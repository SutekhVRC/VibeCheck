import { cn } from "@/lib/utils";
import { withAlpha } from "@/theme/color";
import { LOGO_BANDS, logoColorAt } from "@/theme/logo";
import { fontStacks } from "@/theme/styles";
import { useTheme } from "@/theme/ThemeProvider";
import { type Ref, useId } from "react";

/*
 * The "hedon" wordmark: Comfortaa Bold letters (as outlines) with the app
 * icon's mark as the "o", drawn as a vector so it stays sharp at any size.
 * Each part takes its colour from the theme's logo gradient map. The
 * theme's glow is a soft haze painted behind it, not a CSS filter: the
 * app's webviews (WebKitGTK above all) draw a filtered element as a
 * picture, at the wrong scale on some screens, which blurs the letters.
 * Source: private_UIMockups/hedon/final/build.py; the mark and the "n"
 * were moved since (private_UIMockups/wordmark/alignment.svg).
 */
const LETTERS =
  "M28.2 0.2C34.2 0.2 38.4 -4 38.4 -10V-66.4C38.4 -81 51.4 -92 68.4 -92C86.6 -92 100.2 -81.8 100.2 -59.2V-10C100.2 -4.2 104.6 0.2 110.4 0.2C116.2 0.2 120.6 -4.2 120.6 -10V-59.2C120.6 -92.4 99.8 -110.4 72.4 -110.4C58.8 -110.4 46.8 -105.4 38.4 -97V-146C38.4 -152 34.2 -156.2 28.2 -156.2C22.2 -156.2 18 -152 18 -146V-10C18 -4 22.2 0.2 28.2 0.2Z M206 0.8C218.2 0.8 233.2 -4.2 242.2 -11.4C246.6 -14.8 246.4 -20.2 241.8 -24.2C238.4 -27 233.2 -27 229.2 -24C223.8 -20 214.2 -16.4 206 -16.4C185.8 -16.4 170.6 -29.2 167.6 -47.6H243.6C249 -47.6 252.8 -51.2 252.8 -56.4C252.8 -88 234.2 -110.2 203 -110.2C171.4 -110.2 149 -87.2 149 -54.6C149 -22.2 172.6 0.8 206 0.8ZM203 -93C221 -93 232 -80.8 234.4 -63.6H167.8C170.8 -81 183.2 -93 203 -93Z M324.4 0.8C355.6 0.8 379.2 -23.2 379.4 -54.8V-146C379.4 -152 375.2 -156.2 369.2 -156.2C363.2 -156.2 359 -152 359 -146V-92C349.8 -103.2 336.2 -110.2 320.4 -110.2C291.2 -110.2 269.2 -86.4 269.2 -54.8C269.2 -23.2 293 0.8 324.4 0.8ZM324.4 -17.2C304.2 -17.2 288.8 -33.4 288.8 -54.8C288.8 -76.2 304.2 -92.2 324.4 -92.2C344.6 -92.2 359.8 -76.2 359.8 -54.8C359.8 -33.4 344.6 -17.2 324.4 -17.2Z";

/** The "n": moved left (N_SHIFT) so the mark has even gaps either side */
const LETTER_N =
  "M567.3 0.2C573.3 0.2 577.5 -4 577.5 -10V-66.4C577.5 -81 590.5 -92 607.5 -92C625.7 -92 639.3 -81.8 639.3 -59.2V-10C639.3 -4.2 643.7 0.2 649.5 0.2C655.3 0.2 659.7 -4.2 659.7 -10V-59.2C659.7 -92.4 638.9 -110.4 611.5 -110.4C597.9 -110.4 585.9 -105.4 577.5 -97V-99.2C577.5 -105.2 573.3 -109.4 567.3 -109.4C561.3 -109.4 557.1 -105.2 557.1 -99.2V-10C557.1 -4 561.3 0.2 567.3 0.2Z";
const N_SHIFT = -19.7;

/**
 * The app icon's mark, a 100-unit box, placed as the "o": its outer ring
 * as tall as the small letters (x-height 110, baseline 0) and centred on
 * them, 22 units from the "d" and the "n"
 */
const MARK = { x: 458.4, y: -55, scale: 1.34 };

export default function Wordmark({
  badge,
  mark,
  className,
}: {
  /** A short word in a badge after the name */
  badge?: string;
  /** One colour for the whole mark, in place of the theme's */
  mark?: string;
  className?: string;
}) {
  const { theme } = useTheme();
  const { stops, glow } = theme.logo;
  const haloId = `wordmark-halo-${useId().replace(/:/g, "")}`;
  const letters = logoColorAt(stops, LOGO_BANDS.letters);
  const rings = mark ?? logoColorAt(stops, LOGO_BANDS.rings);
  const dot = mark ?? logoColorAt(stops, LOGO_BANDS.dot);

  return (
    <div
      role="img"
      aria-label={badge ? `hedon ${badge}` : "hedon"}
      className={cn("relative flex min-w-0 items-center gap-1.5", className)}
    >
      {glow && (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-x-3 -inset-y-2"
          style={{
            background: `radial-gradient(closest-side, ${withAlpha(glow, 0.22)}, transparent)`,
          }}
        />
      )}
      <svg
        viewBox="14 -160.2 630 165"
        className="relative h-full w-auto min-w-0 shrink"
        aria-hidden
      >
        <path fill={letters} d={LETTERS} />
        <path
          fill={letters}
          d={LETTER_N}
          transform={`translate(${N_SHIFT} 0)`}
        />
        <g
          transform={`translate(${MARK.x} ${MARK.y}) scale(${MARK.scale}) translate(-50 -50)`}
        >
          <MarkShapes rings={rings} dot={dot} haloId={haloId} />
        </g>
      </svg>
      {badge && (
        // The same font and corners on every theme, like the letters
        <span
          className="wordmark-badge relative -mt-1.5 shrink-0 rounded-[4px] px-1.5 text-[11px] font-bold leading-[17px]"
          style={{
            background: letters,
            color: theme.colors.background,
            fontFamily: fontStacks.rounded,
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}

/** The app icon's mark in a 100-unit box (centred on 50,50) */
export function MarkShapes({
  rings,
  dot,
  haloId,
  outerRef,
  innerRef,
  coreClassName,
}: {
  rings: string;
  dot: string;
  haloId: string;
  /** Groups around the outer and inner rings, for something that turns
   * them (LiveMark) */
  outerRef?: Ref<SVGGElement>;
  innerRef?: Ref<SVGGElement>;
  /** Classes for the halo and dot's group, scaled about their centre */
  coreClassName?: string;
}) {
  return (
    <>
      <defs>
        <radialGradient id={haloId}>
          <stop offset="0.45" stopColor={dot} />
          <stop offset="1" stopColor={dot} stopOpacity="0" />
        </radialGradient>
      </defs>
      <g ref={outerRef}>
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={rings}
          strokeWidth="5"
          opacity="0.35"
          strokeDasharray="44 19"
          strokeLinecap="round"
          transform="rotate(-20 50 50)"
        />
      </g>
      <g ref={innerRef}>
        <circle
          cx="50"
          cy="50"
          r="29"
          fill="none"
          stroke={rings}
          strokeWidth="5"
          opacity="0.7"
          strokeDasharray="34 12.5"
          strokeLinecap="round"
          transform="rotate(15 50 50)"
        />
      </g>
      <g
        className={coreClassName}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
      >
        <circle cx="50" cy="50" r="21" fill={`url(#${haloId})`} />
        <circle cx="50" cy="50" r="12" fill={dot} />
      </g>
    </>
  );
}

/** The app icon's mark on its own, coloured like the wordmark's "o" */
export function LogoMark({
  mark,
  className,
}: {
  /** One colour for the whole mark, in place of the theme's */
  mark?: string;
  className?: string;
}) {
  const { stops } = useTheme().theme.logo;
  const haloId = `logo-mark-halo-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="7 7 86 86" className={className} aria-hidden>
      <MarkShapes
        rings={mark ?? logoColorAt(stops, LOGO_BANDS.rings)}
        dot={mark ?? logoColorAt(stops, LOGO_BANDS.dot)}
        haloId={haloId}
      />
    </svg>
  );
}
