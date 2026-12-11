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

test("writes type=tel for a phone number", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page('<input type="number" autoComplete="tel" />'),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'type="number" on an autoComplete="tel" field adds a spinner, changes the value on scroll and drops a leading zero. Write type="tel".',
  ]);
});

test("reads a token after a section and the attribute as Solid writes it", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input type="number" autoComplete="shipping postal-code" />',
        '<input type="number" autocomplete="one-time-code" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'type="number" on an autoComplete="shipping postal-code" field adds a spinner, changes the value on scroll and drops a leading zero. Write type="text" inputMode="numeric".',
    'type="number" on an autocomplete="one-time-code" field adds a spinner, changes the value on scroll and drops a leading zero. Write type="text" inputmode="numeric".',
  ]);
});

test("leaves real numbers and text inputs", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input type="number" />',
        '<input type="text" inputMode="numeric" autoComplete="one-time-code" />',
        '<input type="number" autoComplete="off" />',
        '<input type="number" autoComplete="bday-year" />',
        '<input type="number" autoComplete={props.className} />',
        '<Input type="number" autoComplete="one-time-code" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("writes only the type when the field already sets inputMode", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<input type="number" inputMode="numeric" autoComplete="one-time-code" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'type="number" on an autoComplete="one-time-code" field adds a spinner, changes the value on scroll and drops a leading zero. Write type="text".',
  ]);
});
