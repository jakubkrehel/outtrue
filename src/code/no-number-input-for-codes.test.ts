import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-number-input-for-codes";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a number input that holds a code", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<input type="number" autoComplete="one-time-code" />'].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'type="number" on an autoComplete="one-time-code" field adds a spinner, changes the value on scroll and drops a leading zero. Write type="text" inputMode="numeric".',
  ]);
});

test("leaves real numbers and text inputs", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input type="number" />',
        '<input type="text" inputMode="numeric" autoComplete="one-time-code" />',
        '<input type="number" autoComplete="off" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
