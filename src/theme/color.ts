/** Small colour helpers for theme hex strings ("#rrggbb") */

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) {
    throw new Error(`Theme colour "${hex}" must be a 6-digit hex like #f7b2d9`);
  }
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

function toHex([r, g, b]: Rgb) {
  return `#${[r, g, b]
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Blend from `a` (t = 0) to `b` (t = 1) */
export function mix(a: string, b: string, t: number) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return toHex(ca.map((c, i) => c + (cb[i] - c) * t) as Rgb);
}

/** CSS rgba() string, e.g. for glows */
export function withAlpha(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** "r g b" channel string used by the --theme-* CSS variables */
export function toChannels(hex: string) {
  return hexToRgb(hex).join(" ");
}

/** WCAG relative luminance, 0 (black) to 1 (white) */
function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1 to 21 */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * `layer` pushed further from `base` in the same direction (keeping its hue)
 * until the two reach `ratio` contrast. Never brings them closer, so a layer
 * that already stands out is left as it is.
 */
export function separate(layer: string, base: string, ratio: number) {
  const l = hexToRgb(layer);
  const b = hexToRgb(base);
  let out = layer;
  for (let k = 1; contrast(out, base) < ratio && k <= 3; k += 0.05) {
    out = toHex(l.map((c, i) => b[i] + (c - b[i]) * k) as Rgb);
  }
  return out;
}

/**
 * `color` blended toward `toward` until it reaches `ratio` contrast against
 * `on`, but at most `limit` of the way. Never lowers the contrast.
 */
export function lift(
  color: string,
  toward: string,
  on: string,
  ratio: number,
  limit: number,
) {
  let out = color;
  for (
    let t = 0.05;
    contrast(out, on) < ratio && t <= limit + 1e-9;
    t += 0.05
  ) {
    out = mix(color, toward, t);
  }
  return out;
}
