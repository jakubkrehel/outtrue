import type { UserConfig } from "tsdown";

export default {
  entry: ["src/plugin.ts"],
  failOnWarn: "ci-only",
  logLevel: "warn",
} satisfies UserConfig;
