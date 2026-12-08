import { HeartCrack } from "lucide-react";
import { defineTheme } from "../defineTheme";

// Black and white and a little heartbroken: stark white on black, hard white
// shadows, kitten ears, and bows, broken hearts and spiderwebs. Only the
// good and bad colours keep a faint tint, so on and off still read.
export default defineTheme({
  id: "heartache",
  name: "Heartache",
  colors: {
    background: "#050505",
    surface: "#0e0e0e",
    raised: "#181818",
    border: "#3a3a3a",
    text: "#f5f5f5",
    muted: "#8c8c8c",
    primary: "#b0b0b0",
    secondary: "#7a7a7a",
    success: "#cfe8d6",
    danger: "#f2a7ae",
    info: "#d6d6d6",
    warning: "#e8dcc0",
    onAccent: "#050505",
  },
  logo: {
    // Black and white: white outlines, a grey "VIBE", white lips and "check"
    stops: [
      { brightness: 0, color: "#f5f5f5" },
      { brightness: 0.1, color: "#f5f5f5" },
      { brightness: 0.18, color: "#5c5c5c" },
      { brightness: 0.29, color: "#5c5c5c" },
      { brightness: 0.36, color: "#bdbdbd" },
      { brightness: 0.56, color: "#e6e6e6" },
      { brightness: 0.97, color: "#ffffff" },
      { brightness: 1, color: "#ffffff" },
    ],
    glow: null,
  },
  text: {
    scanButton: "Find someone",
    scanning: "Waiting",
    noToysTitle: "No one's here",
    noToysHint: "Press “Find someone”. They'll come",
  },
  decorations: {
    ears: "kitten",
    pattern: "heartache",
    icon: HeartCrack,
    shadows: "hard",
    font: "sans",
  },
});
