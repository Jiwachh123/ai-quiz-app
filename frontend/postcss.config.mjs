import path from "path";
import { fileURLToPath } from "url";

// Point Tailwind at the config next to this file, whatever folder the app is started from.
const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    tailwindcss: { config: path.join(here, "tailwind.config.ts") },
    autoprefixer: {},
  },
};

export default config;
