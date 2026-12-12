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

test.each(["code-recommended", "code-strict", "code-all"])(
  "%s reports text contrast as a warning",
  (preset) => {
    expect(jsonConfig(preset).rules["outtrue/text-contrast"]).toBe("warn");
  },
);

test("code-strict turns on every rule of code-recommended", () => {
  const strict = Object.keys(jsonConfig("code-strict").rules);

  expect(
    Object.keys(jsonConfig("code-recommended").rules).filter(
      (rule) => !strict.includes(rule),
    ),
  ).toStrictEqual([]);
});

test("code-opinionated holds no rule of code-strict", () => {
  const strict = Object.keys(jsonConfig("code-strict").rules);

  expect(
    Object.keys(jsonConfig("code-opinionated").rules).filter((rule) =>
      strict.includes(rule),
    ),
  ).toStrictEqual([]);
});

function smallestPreset(rule: string, presets: string[], otherwise: string) {
  return (
    presets.find((preset) => Object.hasOwn(jsonConfig(preset).rules, rule)) ??
    otherwise
  ).replace(/^code-/, "");
}

test("README lists every rule once, under the smallest preset that turns it on", () => {
  const readme = readFileSync(
    fileURLToPath(new URL("../README.md", import.meta.url)),
    "utf8",
  );
  const listed = [
    ...readme.matchAll(/^\| `([\da-z-]+)` +\|.*\| ([a-z]+) +\|$/gm),
  ].map(([, rule, preset]) => `${rule} ${preset}`);

  expect(listed.toSorted()).toStrictEqual(
    [
      ...Object.keys(plugin.rules).map(
        (rule) =>
          `${rule} ${smallestPreset(`design-system/${rule}`, ["base", "recommended"], "all")}`,
      ),
      ...Object.keys(code.rules).map(
        (rule) =>
          `${rule} ${smallestPreset(`outtrue/${rule}`, ["code-recommended", "code-strict", "code-opinionated"], "options")}`,
      ),
    ].toSorted(),
  );
});

test("root smoothing is recommended and disabled submit is opt-in", () => {
  for (const name of ["code-recommended", "code-strict", "code-all"]) {
    expect(jsonConfig(name).rules["outtrue/antialiased-on-root"]).toBe("error");
  }
  expect(
    jsonConfig("code-strict").rules["outtrue/no-disabled-submit"],
  ).toBeUndefined();
  expect(
    jsonConfig("code-opinionated").rules["outtrue/no-disabled-submit"],
  ).toBe("error");
});
