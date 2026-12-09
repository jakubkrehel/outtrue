import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

import code from "./code.ts";
import plugin from "./plugin.ts";

function ruleFiles(folder: string) {
  return readdirSync(fileURLToPath(new URL(folder, import.meta.url)))
    .filter((name) => name.endsWith(".ts") && !name.includes(".test"))
    .map((name) => name.replace(/\.ts$/, ""))
    .toSorted();
}

function jsonConfig(name: string) {
  return JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../configs/${name}.json`, import.meta.url)),
      "utf8",
    ),
  ) as { rules: Record<string, string> };
}

const plugins = [
  { all: "all", folder: "rules", name: "design-system", rules: plugin.rules },
  { all: "code-all", folder: "code", name: "outtrue", rules: code.rules },
];

test.each(plugins)(
  "every $name rule file is registered under its file name",
  ({ folder, rules }) => {
    expect(Object.keys(rules).toSorted()).toStrictEqual(ruleFiles(folder));
  },
);

test.each(plugins)(
  "the $all config turns on every $name rule",
  ({ all, folder, name }) => {
    expect(Object.keys(jsonConfig(all).rules).toSorted()).toStrictEqual(
      ruleFiles(folder).map((rule) => `${name}/${rule}`),
    );
  },
);

const configs = {
  all: plugin.configs.all,
  base: plugin.configs.base,
  "code-all": code.configs.all,
  "code-recommended": code.configs.recommended,
  "code-strict": code.configs.strict,
  recommended: plugin.configs.recommended,
};

test.each(Object.entries(configs))(
  "the plugin's %s config has the rules of its JSON file",
  (name, config) => {
    expect(config.rules).toStrictEqual(jsonConfig(name).rules);
  },
);

test("every JSON config has a plugin config", () => {
  const files = readdirSync(
    fileURLToPath(new URL("../configs", import.meta.url)),
  )
    .map((name) => name.replace(/\.json$/, ""))
    .toSorted();

  expect(Object.keys(configs).toSorted()).toStrictEqual(files);
});
