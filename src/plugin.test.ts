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

test("every JSON config is one of a plugin's configs", () => {
  const files = readdirSync(
    fileURLToPath(new URL("../configs", import.meta.url)),
  )
    .map((name) => name.replace(/\.json$/, ""))
    .toSorted();

  expect(
    [
      ...Object.keys(plugin.configs),
      ...Object.keys(code.configs).map((name) => `code-${name}`),
    ].toSorted(),
  ).toStrictEqual(files);
});
