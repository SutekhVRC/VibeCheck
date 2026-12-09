import { Moon } from "lucide-react";
import { defineTheme } from "../defineTheme";

// Dark and sensual: wine and rose on black velvet, candlelit bone text, a
// serif face, sharp corners, and roses, bats and crescent moons
export default defineTheme({
  id: "gothic",
  name: "Gothic",
  colors: {
    background: "#070507",
    surface: "#110b10",
    raised: "#1b1219",
    border: "#3a2232",
    text: "#f2e6e9",
    muted: "#9b8590",
    primary: "#c3284f",
    secondary: "#b79ad6",
    success: "#8fd6a8",
    danger: "#ff6b5e",
    info: "#a9b4ff",
    warning: "#e8b860",
    onAccent: "#0c0509",
  },
  text: {
    scanButton: "Call them to you",
    scanning: "Calling",
    noToysTitle: "The night is quiet",
    noToysHint: "Press “Call them to you” and see who answers",
  },
  decorations: {
    pattern: "gothic",
    icon: Moon,
    corners: "sharp",
    shadows: "glow",
    font: "serif",
  },
});
