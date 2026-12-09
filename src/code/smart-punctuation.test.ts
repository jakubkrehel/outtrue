import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/smart-punctuation";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports straight punctuation in copy", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>Loading...</p>",
        "<p>Don't worry</p>",
        '<input placeholder="Search..." />',
        '<p>She said "hello" to me</p>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This copy has straight punctuation. Write … for three periods.",
    "This copy has straight punctuation. Write ’ for the apostrophe.",
    "This copy has straight punctuation. Write … for three periods.",
    "This copy has straight punctuation. Write “ and ” for the quotes.",
  ]);
});

test("leaves typographic marks, code and measurements", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<code>a...b</code>",
        "<p>Loading… don’t “worry”</p>",
        '<p>5" by 6" and &quot;quoted&quot;</p>',
        '<div data-range="a...b" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("writes the marks", () => {
  expect(
    fixed(rule, page('<p title="Wait...">Don\'t say "no"...</p>')),
  ).toContain('<p title="Wait…">Don’t say “no”…</p>');
});
