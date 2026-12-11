import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/explicit-locale";

const reason =
  "formats in the locale of whatever runs it, so the server and the browser can print different text.";

const oneLanguage = 'a fixed tag such as "en-US" in an app with one language.';

test("reports a date formatted with no arguments", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      "export const day = (date: Date) => date.toLocaleDateString();\nexport const time = (date?: Date) => date?.toLocaleTimeString();\nexport const sent = new Date().toLocaleString();\n",
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    `toLocaleDateString() ${reason} Pass the locale the page renders in and the options, such as toLocaleDateString(locale, { dateStyle: "medium" }), or ${oneLanguage}`,
    `toLocaleTimeString() ${reason} Pass the locale the page renders in and the options, such as toLocaleTimeString(locale, { timeStyle: "short" }), or ${oneLanguage}`,
    `toLocaleString() ${reason} Pass the locale the page renders in and the options, such as toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }), or ${oneLanguage}`,
  ]);
});

test("reports a locale left undefined, empty or as the default", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'export const long = (date: Date) => date.toLocaleDateString(undefined, { dateStyle: "long" });',
      'export const clock = (date: Date) => date.toLocaleTimeString([], { hour: "2-digit" });',
      'export const month = (date: Date) => date.toLocaleString("default", { month: "short" });',
      "export const total = (count: number) => count.toLocaleString(undefined);",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    `toLocaleDateString(undefined, …) ${reason} Replace undefined with the locale the page renders in, such as toLocaleDateString(locale, …), or with ${oneLanguage}`,
    `toLocaleTimeString([], …) ${reason} Replace [] with the locale the page renders in, such as toLocaleTimeString(locale, …), or with ${oneLanguage}`,
    `toLocaleString("default", …) ${reason} Replace "default" with the locale the page renders in, such as toLocaleString(locale, …), or with ${oneLanguage}`,
    `toLocaleString(undefined) ${reason} Replace undefined with the locale the page renders in, such as toLocaleString(locale), or with ${oneLanguage}`,
  ]);
});

test("reports an Intl formatter built with no locale", () => {
  const result = lint(rule, {
    "src/lib/format.ts": [
      "export const number = new Intl.NumberFormat();",
      'export const date = Intl.DateTimeFormat(undefined, { month: "short" });',
      'export const relative = new Intl.RelativeTimeFormat([], { numeric: "auto" });',
      "export const list = new Intl.ListFormat().format(['a', 'b']);",
      "export const plural = (count: number) => new Intl.PluralRules().select(count);",
      "",
    ].join("\n"),
  });

  expect(result["src/lib/format.ts"]).toStrictEqual([
    `new Intl.NumberFormat() ${reason} Pass the locale the page renders in, such as new Intl.NumberFormat(locale), or ${oneLanguage}`,
    `Intl.DateTimeFormat(undefined, …) ${reason} Replace undefined with the locale the page renders in, such as Intl.DateTimeFormat(locale, …), or with ${oneLanguage}`,
    `new Intl.RelativeTimeFormat([], …) ${reason} Replace [] with the locale the page renders in, such as new Intl.RelativeTimeFormat(locale, …), or with ${oneLanguage}`,
    `new Intl.ListFormat() ${reason} Pass the locale the page renders in, such as new Intl.ListFormat(locale), or ${oneLanguage}`,
    `new Intl.PluralRules() ${reason} Pass the locale the page renders in, such as new Intl.PluralRules(locale), or ${oneLanguage}`,
  ]);
});

test("leaves an Intl call that reads the runtime's settings or checks an option", () => {
  const result = lint(rule, {
    "src/lib/time-zone.ts": [
      "export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;",
      "export const language = new Intl.NumberFormat().resolvedOptions().locale;",
      "export function isZone(timeZone: string) {",
      "  try {",
      "    Intl.DateTimeFormat(undefined, { timeZone });",
      "    return true;",
      "  } catch {",
      "    return false;",
      "  }",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/lib/time-zone.ts"]).toHaveLength(0);
});

test("leaves a date compared or written to the console, which no reader sees", () => {
  const result = lint(rule, {
    "scripts/build.ts":
      'console.log(`[${new Date().toLocaleTimeString()}] Built the site`);\nconsole.info("Built on", new Date().toLocaleDateString());\nconsole.log(new Intl.NumberFormat().format(1200), new Date().toLocaleString());\n',
    "src/lib/dates.ts":
      "export const isToday = (date: Date) =>\n  date.toLocaleDateString() === new Date().toLocaleDateString();\nexport const moved = (from?: Date, to?: Date) =>\n  from?.toLocaleTimeString() !== to?.toLocaleTimeString();\nexport const sameDay = (a: Date, b: Date) =>\n  a.toLocaleDateString(undefined) === b.toLocaleDateString(undefined);\n",
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("reports a date compared with text written in one locale", () => {
  const result = lint(rule, {
    "src/lib/dates.ts":
      'export const isNewYear = (date: Date) => date.toLocaleDateString() === "1/1/2027";\nexport const same = (date: Date) =>\n  date.toLocaleDateString() === new Date().toLocaleDateString("en-US");\n',
  });

  expect(result["src/lib/dates.ts"]).toHaveLength(2);
});

test("leaves a call that names the locale, a number's toLocaleString() and sorting", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'export const day = (date: Date) => date.toLocaleDateString("en-US");',
      'export const local = (date: Date, locale: string) => date.toLocaleDateString(locale, { month: "long" });',
      "export const count = (value: number) => value.toLocaleString();",
      "export const stamp = (date: Date) => date.toLocaleString();",
      'export const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });',
      "export const own = (locale: string) => new Intl.DateTimeFormat(locale);",
      "export const words = new Intl.Segmenter(undefined, { granularity: 'word' });",
      "export const sorted = (names: string[]) => names.toSorted((a, b) => a.localeCompare(b));",
      "export const order = new Intl.Collator().compare;",
      'export const supported = Intl.DateTimeFormat.supportedLocalesOf(["de"]);',
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves local formatters and dynamic method names", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { Intl } from "./localized";',
      "export const total = new Intl.NumberFormat();",
      "export const local = (Date: LocalDate) => new Date().toLocaleString();",
      "export const custom = (date: Date, toLocaleDateString: string) => date[toLocaleDateString]();",
      "export const format = (date: Date, undefined: string) => date.toLocaleDateString(undefined);",
    ].join("\n"),
  });
  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
