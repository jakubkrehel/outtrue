import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/dialog-needs-name";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a dialog with no name", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<div role="dialog" />', "<dialog open />"].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '<div role="dialog"> has no name, so a screen reader announces only "dialog". Add aria-labelledby with the id of its heading, or aria-label.',
    '<dialog> has no name, so a screen reader announces only "dialog". Add aria-labelledby with the id of its heading, or aria-label.',
  ]);
});

test("leaves a named dialog and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="dialog" aria-labelledby="title" />',
        '<dialog aria-label="Settings" />',
        '<div role="dialog" {...props} />',
        '<Sheet role="dialog" />',
        "<div role={props.className} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
