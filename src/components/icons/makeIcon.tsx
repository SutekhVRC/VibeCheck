import { forwardRef, type SVGProps } from "react";

/*
 * VibeCheck's own icons: 24 x 24 outlines in the text colour, with one
 * accent in the theme's colour. Drawn for what each thing is in VibeCheck
 * Keep new ones in the same style.
 * Used like a lucide icon: <ToysIcon className="h-4 w-4" />.
 */

const STROKE = {
  fill: "none",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export type VcIcon = ReturnType<typeof makeIcon>;

/** An icon from its outline, accent strokes and accent fills (SVG markup) */
export function makeIcon(
  name: string,
  outline: string,
  accentLines: string,
  accentFills: string,
) {
  const Icon = forwardRef<SVGSVGElement, SVGProps<SVGSVGElement>>(
    function Icon(props, ref) {
      return (
        <svg
          ref={ref}
          xmlns="http://www.w3.org/2000/svg"
          width={24}
          height={24}
          viewBox="0 0 24 24"
          aria-hidden
          {...props}
        >
          <g
            {...STROKE}
            stroke="currentColor"
            dangerouslySetInnerHTML={{ __html: outline }}
          />
          {accentLines && (
            <g
              {...STROKE}
              stroke="rgb(var(--theme-primary))"
              dangerouslySetInnerHTML={{ __html: accentLines }}
            />
          )}
          {accentFills && (
            <g
              fill="rgb(var(--theme-primary))"
              dangerouslySetInnerHTML={{ __html: accentFills }}
            />
          )}
        </svg>
      );
    },
  );
  Icon.displayName = name;
  return Icon;
}
