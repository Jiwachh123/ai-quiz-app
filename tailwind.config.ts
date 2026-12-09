import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import colors from "tailwindcss/colors";

// Dark / light mode: every slate colour (and the light shades of accent colours) reads a CSS variable.
// :root holds the dark values, html.light holds the light values, so the same class names work in both themes.
const rgb = (hex: string) => {
  const h = hex.replace("#", "");
  return `${parseInt(h.slice(0, 2), 16)} ${parseInt(h.slice(2, 4), 16)} ${parseInt(h.slice(4, 6), 16)}`;
};
const c = colors as any;

// light-mode value for each slate step (page = slate-100, cards = white, text = dark)
const SLATE_LIGHT: Record<number, string> = {
  950: c.slate[100],
  900: "#ffffff",
  800: c.slate[200],
  700: c.slate[300],
  600: c.slate[400],
  500: c.slate[500],
  400: c.slate[600],
  300: c.slate[700],
  200: c.slate[800],
  100: c.slate[900],
  50: c.slate[950],
};
const SLATE_STEPS = Object.keys(SLATE_LIGHT).map(Number);

const FAMILIES = ["indigo", "purple", "emerald", "amber", "rose", "red", "sky", "blue", "green", "teal", "cyan", "orange", "violet", "yellow", "pink", "fuchsia", "lime"];
const FLIP: Record<number, number> = { 100: 900, 200: 800, 300: 700, 400: 600 }; // pale text colours become dark in light mode

const extendColors: Record<string, any> = {
  white: "rgb(var(--c-white) / <alpha-value>)",
  slate: Object.fromEntries(SLATE_STEPS.map((s) => [s, `rgb(var(--c-slate-${s}) / <alpha-value>)`])),
};
for (const f of FAMILIES) {
  extendColors[f] = Object.fromEntries(Object.keys(FLIP).map((s) => [s, `rgb(var(--c-${f}-${s}) / <alpha-value>)`]));
}

const config: Config = {
  // paths are relative to THIS file (frontend/), so they work from any folder
  content: {
    relative: true,
    files: [
      "./{app,views,components,lib}/**/*.{js,ts,jsx,tsx,mdx}",
      "../backend/**/*.{js,ts,jsx,tsx,mdx}",
    ],
  },
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
        },
        ...extendColors,
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      const dark: Record<string, string> = { "--c-white": "255 255 255" };
      const light: Record<string, string> = { "--c-white": rgb(c.slate[900]) };
      for (const s of SLATE_STEPS) {
        dark[`--c-slate-${s}`] = rgb(c.slate[s]);
        light[`--c-slate-${s}`] = rgb(SLATE_LIGHT[s]);
      }
      for (const f of FAMILIES) {
        for (const [s, flipped] of Object.entries(FLIP)) {
          dark[`--c-${f}-${s}`] = rgb(c[f][Number(s)]);
          light[`--c-${f}-${s}`] = rgb(c[f][flipped]);
        }
      }
      addBase({ ":root": dark, "html.light": light });
    }),
  ],
};
export default config;
