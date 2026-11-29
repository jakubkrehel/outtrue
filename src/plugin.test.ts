import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

import plugin, { DOCS } from "./plugin.ts";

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

test("every rule links to its section of the docs", () => {
  for (const [name, rule] of Object.entries(plugin.rules)) {
    expect(rule.meta.docs.url).toBe(`https://jakub.kr/outtrue#${name}`);
  }
});

test.skipIf(process.env["OUTTRUE_DOCS"] !== "live")(
  "every rule has a section on the live docs page",
  async () => {
    const page = await (await fetch(DOCS)).text();

    expect(
      Object.keys(plugin.rules).filter(
        (name) => !page.includes(`id="${name}"`),
      ),
    ).toStrictEqual([]);
  },
);
