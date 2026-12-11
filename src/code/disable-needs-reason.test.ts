import { expect, test } from "vitest";

import { both } from "../rules/rule.test-utils.ts";

function lint(code: string) {
  return both(
    {
      files: { "src/app/page.tsx": code },
      rules: {
        "outtrue/disable-needs-reason": undefined,
        "outtrue/explicit-locale": undefined,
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
      "// eslint-disable-next-line outtrue/explicit-locale\nexport const day = new Date().toLocaleDateString();\n\nexport const time = new Date().toLocaleTimeString(); // eslint-disable-line outtrue/explicit-locale\n",
    ),
  ).toStrictEqual([
    "eslint-disable-next-line outtrue/explicit-locale has no reason. Say why this is the exception after two dashes: eslint-disable-next-line outtrue/explicit-locale -- the reason.",
    "eslint-disable-line outtrue/explicit-locale has no reason. Say why this is the exception after two dashes: eslint-disable-line outtrue/explicit-locale -- the reason.",
  ]);
});

test("reads a reason after more than two dashes, as both linters do", () => {
  expect(
    lint(
      "// eslint-disable-next-line outtrue/explicit-locale --- the CLI prints in the machine's locale\nexport const day = new Date().toLocaleDateString();\n\n/* eslint-disable outtrue/explicit-locale ---- the CLI prints in the machine's locale */\nexport const time = new Date().toLocaleTimeString();\n",
    ),
  ).toHaveLength(0);
});

test("leaves a blanket disable that silences the report about itself", () => {
  expect(
    lint(
      "/* oxlint-disable */\nexport const a = 1;\nexport const b = 2; // oxlint-disable-line\n",
    ),
  ).toHaveLength(0);
});

test("moves a reason written where the rule names go", () => {
  expect(
    lint(
      "// oxlint-disable-next-line no-console: the CLI prints to stdout\nexport const a = 1;\n\n// oxlint-disable-next-line no-alert --the prompt is the whole UI\nexport const b = 2;\n",
    ),
  ).toStrictEqual([
    "oxlint-disable-next-line no-console: the CLI prints to stdout puts its reason where the rule names go. Write it after two dashes: oxlint-disable-next-line no-console -- the CLI prints to stdout.",
    "oxlint-disable-next-line no-alert --the prompt is the whole UI puts its reason where the rule names go. Write it after two dashes: oxlint-disable-next-line no-alert -- the prompt is the whole UI.",
  ]);
});

test("leaves a disable comment that says why, and other comments", () => {
  expect(
    lint(
      "// eslint-disable-next-line outtrue/explicit-locale -- the CLI prints in the machine's locale\nexport const day = new Date().toLocaleDateString();\n\n// disabled for now\nexport const a = 1;\n",
    ),
  ).toHaveLength(0);
});
