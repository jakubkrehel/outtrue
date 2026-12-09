import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-w-screen";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a viewport width that can overflow", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<div className="w-screen bg-black" />'].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "w-screen is the viewport width with the scrollbar included, so the page scrolls sideways wherever scrollbars take up space. Write w-full, or clip the overflow on a parent.",
  ]);
});

test("leaves a fixed, capped or clipped element", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="fixed w-screen" />',
        '<div className="w-screen max-w-md" />',
        '<div className="overflow-x-hidden"><div className="w-screen" /></div>',
        '<div className={props.className}><div className="w-screen" /></div>',
        '<div className="h-screen w-full" />',
        '<div className="before:absolute before:w-screen" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
