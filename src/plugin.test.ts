import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

import plugin from "./plugin.ts";

const ruleFiles = readdirSync(fileURLToPath(new URL("rules", import.meta.url)))
  .filter((name) => name.endsWith(".ts") && !name.includes(".test"))
  .map((name) => name.replace(/\.ts$/, ""))
  .toSorted();

test("every rule file is registered under its file name", () => {
  expect(Object.keys(plugin.rules).toSorted()).toStrictEqual(ruleFiles);
});

test("the all config turns on every rule", () => {
  const config = JSON.parse(
    readFileSync(
      fileURLToPath(new URL("../configs/all.json", import.meta.url)),
      "utf8",
    ),
  ) as { rules: Record<string, string> };

  expect(Object.keys(config.rules).toSorted()).toStrictEqual(
    ruleFiles.map((rule) => `design-system/${rule}`),
  );
});

test.each(["all", "base", "recommended"] as const)(
  "the plugin's %s config has the rules of its JSON file",
  (name) => {
    const config = JSON.parse(
      readFileSync(
        fileURLToPath(new URL(`../configs/${name}.json`, import.meta.url)),
        "utf8",
      ),
    ) as { rules: Record<string, string> };

    expect(plugin.configs[name].rules).toStrictEqual(config.rules);
  },
);

test("every JSON config has a plugin config", () => {
  const files = readdirSync(
    fileURLToPath(new URL("../configs", import.meta.url)),
  )
    .map((name) => name.replace(/\.json$/, ""))
    .toSorted();

  expect(Object.keys(plugin.configs).toSorted()).toStrictEqual(files);
});
