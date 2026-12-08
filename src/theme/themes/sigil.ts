import { Zap } from "lucide-react";
import { defineTheme } from "../defineTheme";
import { logoGradient } from "../logo";

// Cyberpunk cybersigilism: acid green and liquid chrome on blue-black, neon
// glows, thin thorned sigils, and blades rising off the panels
export default defineTheme({
  id: "sigil",
  name: "Sigil",
  colors: {
    background: "#030508",
    surface: "#080c12",
    raised: "#10161f",
    border: "#26303f",
    text: "#e8eef7",
    muted: "#7a8699",
    primary: "#b8ff2e",
    secondary: "#c3cbd9",
    success: "#5dffb0",
    danger: "#ff4d8d",
    info: "#8ab4ff",
    warning: "#ffcf4d",
    onAccent: "#050805",
  },
  logo: {
    // Chrome outlines and "VIBE", acid lips
    stops: logoGradient({
      outline: "#e8eef7",
      vibe: "#8d97a8",
      lips: "#b8ff2e",
      background: "#030508",
      shade: 0.5,
    }),
  },
  text: {
    scanButton: "Jack in",
    scanning: "Searching the net",
    noToysTitle: "No signal",
    noToysHint: "Press “Jack in” to find toys nearby",
  },
  decorations: {
    ears: "thorns",
    pattern: "sigil",
    icon: Zap,
    corners: "sharp",
    shadows: "neon",
    font: "sans",
  },
});
