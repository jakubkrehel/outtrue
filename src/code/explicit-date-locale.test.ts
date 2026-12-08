import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/explicit-date-locale";

test("reports a date formatted with no arguments", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      "export const day = (date: Date) => date.toLocaleDateString();\nexport const time = (date?: Date) => date?.toLocaleTimeString();\n",
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'toLocaleDateString() with no arguments formats in the locale of whatever runs it, so the server and the browser can print different text. Pass the locale and the options, such as toLocaleDateString("en-US", { dateStyle: "medium" }).',
    'toLocaleTimeString() with no arguments formats in the locale of whatever runs it, so the server and the browser can print different text. Pass the locale and the options, such as toLocaleTimeString("en-US", { timeStyle: "medium" }).',
  ]);
});

test("leaves a call that names the locale, and number formatting", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'export const day = (date: Date) => date.toLocaleDateString("en-US");\nexport const local = (date: Date) => date.toLocaleDateString(undefined, { month: "long" });\nexport const count = (value: number) => value.toLocaleString();\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
