import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/transition-covers-change";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a transform list that misses its own property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="transition-[transform,opacity] hover:scale-105" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-[transform,opacity] does not cover hover:scale-105, since Tailwind 4 writes scale as its own property and not as a transform, so the change is instant. Write transition-[scale,opacity], or transition-transform, which covers both.",
  ]);
});

test("leaves a list that covers the change", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="transition-transform hover:scale-105" />',
        '<div className="transition-[scale] hover:scale-105" />',
        '<div className="transition-[transform] hover:skew-x-3 hover:rotate-x-12" />',
        '<div className="transition-[transform] scale-95" />',
        '<div className="transition-[transform,scale] active:scale-95" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
