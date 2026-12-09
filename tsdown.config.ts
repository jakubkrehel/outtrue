import type { UserConfig } from "tsdown";

export default {
  clean: true,
  dts: { sourcemap: false },
  entry: ["src/plugin.ts", "src/code.ts"],
  failOnWarn: "ci-only",
  format: ["esm"],
  logLevel: "warn",
  platform: "node",
  sourcemap: false,
  suppressWarnings: [
    "TypeScript 7.0 does not yet have a stable API and is experimental.",
    "The `tsgo` generator on TypeScript 7.0 is deprecated",
  ],
} satisfies UserConfig;
