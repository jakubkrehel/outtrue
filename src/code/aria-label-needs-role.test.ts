import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/aria-label-needs-role";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a name on a div or span with no role", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<div aria-label="Filters" />', '<span aria-labelledby="title" />'].join(
        "\n      ",
      ),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'aria-label on a <div> with no role is not announced, since a generic element takes no name. Add a role such as role="group", or use an element that has one.',
    'aria-labelledby on a <span> with no role is not announced, since a generic element takes no name. Add a role such as role="group", or use an element that has one.',
  ]);
});

test("leaves elements with a role and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="group" aria-label="Filters" />',
        '<div {...props} aria-label="Filters" />',
        '<nav aria-label="Main" />',
        '<Box aria-label="Filters" />',
        '<button aria-label="Close" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
