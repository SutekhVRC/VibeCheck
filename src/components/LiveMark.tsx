import { appExtensions } from "@/extensions";
import { cn } from "@/lib/utils";
import { LOGO_BANDS, logoColorAt } from "@/theme/logo";
import { useTheme } from "@/theme/ThemeProvider";
import { useEffect, useId, useRef } from "react";
import { MarkShapes } from "./Wordmark";

/*
 * The app's mark, alive: still and dim while Hedon is off; once it's on,
 * the two rings spin opposite ways, each speeding up, coasting to a stop
 * and setting off again at random (now and then backing up a little);
 * while scanning they spin faster and the dot pulses, sending a wave out
 * with each beat. Still with reduced motion.
 */

type State = "off" | "on" | "scanning";

type Ring = {
  /** Degrees, and degrees per second */
  angle: number;
  speed: number;
  /** The speed it's heading for, until `until` (ms, rAF time) */
  target: number;
  until: number;
  /** Its usual way round: 1 clockwise, -1 the other */
  way: 1 | -1;
};

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** A ring's next move: how fast, which way, and for how long */
function nextMove(ring: Ring, scanning: boolean, now: number) {
  const roll = Math.random();
  if (scanning) {
    // Busy: always going, quick, the odd jolt backwards
    if (roll < 0.12) {
      ring.target = -ring.way * between(40, 80);
      ring.until = now + between(300, 700);
    } else {
      ring.target = ring.way * between(110, 240);
      ring.until = now + between(700, 1800);
    }
    return;
  }
  if (roll < 0.3) {
    // Coast to a stop and rest
    ring.target = 0;
    ring.until = now + between(600, 2000);
  } else if (roll < 0.42) {
    // Back up a little
    ring.target = -ring.way * between(20, 60);
    ring.until = now + between(500, 1200);
  } else {
    ring.target = ring.way * between(25, 130);
    ring.until = now + between(1000, 3500);
  }
}

function useSpin(state: State) {
  const outer = useRef<SVGGElement>(null);
  const inner = useRef<SVGGElement>(null);
  const rings = useRef<Ring[]>([
    { angle: 0, speed: 0, target: 0, until: 0, way: -1 },
    { angle: 0, speed: 0, target: 0, until: 0, way: 1 },
  ]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const moving = state !== "off";
    const scanning = state === "scanning";
    // A new state picks new moves straight away
    for (const ring of rings.current) ring.until = 0;

    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      let still = true;
      rings.current.forEach((ring, i) => {
        if (!moving) ring.target = 0;
        else if (now >= ring.until) nextMove(ring, scanning, now);
        // Ease towards the target speed: spin up and coast down smoothly
        ring.speed += (ring.target - ring.speed) * (1 - Math.exp(-dt * 2.5));
        ring.angle = (ring.angle + ring.speed * dt) % 360;
        if (Math.abs(ring.speed) > 0.5 || ring.target !== 0) still = false;
        (i === 0 ? outer : inner).current?.setAttribute(
          "transform",
          `rotate(${ring.angle.toFixed(2)} 50 50)`,
        );
      });
      // Off: run until the rings have coasted to a stop, then rest
      if (moving || !still) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state]);

  return { outer, inner };
}

/** Waves sent out per pulse, and the pulse's length (the CSS keyframes') */
const WAVES = 3;
const BEAT_S = 0.8;

export default function LiveMark({
  state,
  color,
  className,
}: {
  state: State;
  /** One colour for the whole mark, e.g. a toast's (else the logo's) */
  color?: string;
  className?: string;
}) {
  const { stops } = useTheme().theme.logo;
  // One colour for the whole mark when the build sets one, as the logo does
  const mark = color ?? appExtensions.logoMark;
  const ringColor = mark ?? logoColorAt(stops, LOGO_BANDS.rings);
  const dotColor = mark ?? logoColorAt(stops, LOGO_BANDS.dot);
  const haloId = `live-mark-halo-${useId().replace(/:/g, "")}`;
  const { outer, inner } = useSpin(state);
  const scanning = state === "scanning";

  return (
    <div className={cn("relative", className)}>
      {scanning &&
        Array.from({ length: WAVES }, (_, i) => (
          <span
            key={i}
            className="pointer-events-none absolute inset-0 animate-mark-wave rounded-full border-2 motion-reduce:hidden"
            style={{
              borderColor: ringColor,
              boxShadow: `0 0 12px ${ringColor}`,
              // Already under way, a beat apart, so none waits as a still ring
              animationDelay: `-${i * BEAT_S}s`,
            }}
          />
        ))}
      <svg
        viewBox="7 7 86 86"
        className={cn(
          "relative h-full w-full transition-opacity duration-700",
          state === "off" && "opacity-40",
        )}
        aria-hidden
      >
        <MarkShapes
          rings={ringColor}
          dot={dotColor}
          haloId={haloId}
          outerRef={outer}
          innerRef={inner}
          // The dot beats in time with the waves while scanning
          coreClassName={scanning ? "animate-mark-pulse" : undefined}
        />
      </svg>
    </div>
  );
}
