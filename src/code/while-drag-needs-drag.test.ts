import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/while-drag-needs-drag";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports whileDrag with no drag", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ["<m.div whileDrag={{ scale: 1.05 }} />"].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> has whileDrag and no drag prop, so it never runs. Add drag, or remove whileDrag.",
  ]);
});

test("leaves an element that drags", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div drag whileDrag={{ scale: 1.05 }} />",
        '<m.div drag="x" whileDrag={{ scale: 1.05 }} />',
        "<m.div {...props} whileDrag={{ scale: 1.05 }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
