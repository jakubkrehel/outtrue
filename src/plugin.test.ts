import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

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
  ) as { rules: Record<string, unknown> };
}

test("every rule is registered once and enabled in all", () => {
  const files = [...ruleFiles("rules"), ...ruleFiles("code")].toSorted();
  expect(Object.keys(plugin.rules).toSorted()).toStrictEqual(files);
  expect(Object.keys(plugin.configs.all.rules).toSorted()).toStrictEqual(
    files.map((name) => `outtrue/${name}`),
  );
});

test("Oxlint and ESLint expose the same presets under one namespace", () => {
  const files = readdirSync(
    fileURLToPath(new URL("../configs", import.meta.url)),
  ).toSorted();
  expect(files).toStrictEqual(
    Object.keys(plugin.configs)
      .map((name) => name + ".json")
      .toSorted(),
  );
  expect(plugin.meta.name).toBe("outtrue");
  for (const [name, config] of Object.entries(plugin.configs)) {
    expect(jsonConfig(name)).toStrictEqual({
      jsPlugins: [{ name: "outtrue", specifier: "outtrue" }],
      rules: config.rules,
    });
    for (const rule of Object.keys(config.rules))
      expect(Object.hasOwn(plugin.configs.all.rules, rule)).toBe(true);
  }
});

test("recommended includes the design system without a separate preset", () => {
  expect(Object.keys(plugin.configs).toSorted()).toStrictEqual([
    "all",
    "opinionated",
    "recommended",
    "strict",
  ]);
  const recommended = jsonConfig("recommended").rules;
  const design = ruleFiles("rules").filter((name) =>
    Object.hasOwn(recommended, `outtrue/${name}`),
  );
  expect(design).toHaveLength(19);
  expect(recommended).toMatchObject({
    "outtrue/complete-composition": "error",
    "outtrue/index-in-sync": "error",
    "outtrue/no-boolean-variants": "error",
    "outtrue/no-deprecated": "error",
  });
  expect(Object.keys(recommended)).toHaveLength(53);
  expect(Object.keys(jsonConfig("strict").rules)).toHaveLength(78);
  expect(Object.keys(jsonConfig("opinionated").rules)).toHaveLength(2);
});

test("recommended includes logical properties, punctuation and text wrapping", () => {
  expect(jsonConfig("recommended").rules).toMatchObject({
    "outtrue/logical-properties": "error",
    "outtrue/smart-punctuation": "error",
    "outtrue/text-wrap": "error",
  });
});

test.each([
  ["recommended", "warn"],
  ["strict", ["warn", { strict: true }]],
  ["all", ["warn", { strict: true }]],
] as const)("%s reports text contrast as a warning", (preset, expected) => {
  expect(jsonConfig(preset).rules["outtrue/text-contrast"]).toStrictEqual(
    expected,
  );
});

test("strict turns on every rule of recommended", () => {
  const strict = Object.keys(jsonConfig("strict").rules);

  expect(
    Object.keys(jsonConfig("recommended").rules).filter(
      (rule) => !strict.includes(rule),
    ),
  ).toStrictEqual([]);
});

test("opinionated holds no rule of strict", () => {
  const strict = Object.keys(jsonConfig("strict").rules);

  expect(
    Object.keys(jsonConfig("opinionated").rules).filter((rule) =>
      strict.includes(rule),
    ),
  ).toStrictEqual([]);
});

test("README lists every rule once, under the smallest preset that turns it on", () => {
  const readme = readFileSync(
    fileURLToPath(new URL("../README.md", import.meta.url)),
    "utf8",
  );
  const listed = [
    ...readme.matchAll(/^\| `([\da-z-]+)` +\|.*\| ([a-z-]+) +\|$/gm),
  ].map(([, rule, preset]) => `${rule} ${preset}`);

  const presets = ["recommended", "strict", "opinionated"];
  const design = new Set(ruleFiles("rules"));
  const expected = Object.keys(plugin.rules).map((rule) => {
    const preset = presets.find((name) =>
      Object.hasOwn(jsonConfig(name).rules, `outtrue/${rule}`),
    );
    return `${rule} ${preset ?? (design.has(rule) ? "all" : "options")}`;
  });
  expect(listed.toSorted()).toStrictEqual(expected.toSorted());
});

test("root smoothing is recommended and disabled submit is opt-in", () => {
  for (const name of ["recommended", "strict", "all"]) {
    expect(jsonConfig(name).rules["outtrue/antialiased-on-root"]).toBe("error");
  }
  expect(
    jsonConfig("strict").rules["outtrue/no-disabled-submit"],
  ).toBeUndefined();
  expect(jsonConfig("opinionated").rules["outtrue/no-disabled-submit"]).toBe(
    "error",
  );
});
