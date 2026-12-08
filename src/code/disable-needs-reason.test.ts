import { expect, test } from "vitest";

import { both } from "../rules/rule.test-utils.ts";

function lint(code: string) {
  return both(
    {
      files: { "src/app/page.tsx": code },
      rules: {
        "outtrue/disable-needs-reason": undefined,
        "outtrue/explicit-date-locale": undefined,
      },
    },
    (_directory, diagnostics) =>
      diagnostics
        .filter(({ code: rule }) => rule === "outtrue(disable-needs-reason)")
        .map(({ message }) => message),
  );
}

test("reports a disable comment with no reason", () => {
  expect(
    lint(
      "// eslint-disable-next-line outtrue/explicit-date-locale\nexport const day = new Date().toLocaleDateString();\n\nexport const time = new Date().toLocaleTimeString(); // eslint-disable-line outtrue/explicit-date-locale\n",
    ),
  ).toStrictEqual([
    "eslint-disable-next-line outtrue/explicit-date-locale has no reason. Say why this is the exception after two dashes: eslint-disable-next-line outtrue/explicit-date-locale -- the reason.",
    "eslint-disable-line outtrue/explicit-date-locale has no reason. Say why this is the exception after two dashes: eslint-disable-line outtrue/explicit-date-locale -- the reason.",
  ]);
});

test("leaves a disable comment that says why, and other comments", () => {
  expect(
    lint(
      "// eslint-disable-next-line outtrue/explicit-date-locale -- the CLI prints in the machine's locale\nexport const day = new Date().toLocaleDateString();\n\n// disabled for now\nexport const a = 1;\n",
    ),
  ).toHaveLength(0);
});
