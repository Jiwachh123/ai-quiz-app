import type { NextConfig } from "next";
import path from "path";
import fs from "fs";
import { loadEnvConfig } from "@next/env";

// The app lives in frontend/, but package.json and .env.local stay in the project root.
// Find the root (works whether the command starts in the root or in frontend/) and load .env.local from it.
const cwd = process.cwd();
const root = fs.existsSync(path.join(cwd, "frontend")) ? cwd : path.resolve(cwd, "..");
if (fs.existsSync(path.join(root, ".env.local")) || fs.existsSync(path.join(root, ".env"))) {
  loadEnvConfig(root, process.env.NODE_ENV !== "production", console, true);
}

const nextConfig: NextConfig = {
  // Hides the round "N" Next.js badge shown at the bottom-left while developing
  devIndicators: false,
  // The backend/ folder sits next to frontend/, so allow importing code from outside it
  experimental: { externalDir: true },
  outputFileTracingRoot: root,
};

export default nextConfig;
