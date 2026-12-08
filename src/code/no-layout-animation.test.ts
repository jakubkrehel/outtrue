import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-layout-animation";

const page = (body: string) =>
  `import { m } from "motion/react";\n\nexport default function Fixture() {\n  return ${body};\n}\n\nexport const used = m;\n`;

test("reports layout properties in a transition or will-change list", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="transition-[width,opacity] md:will-change-[height] transition-[margin-left]" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-[width,opacity] transitions width, which runs layout on every frame. Animate transform, opacity, filter or clip-path, or use a layout animation.",
    "md:will-change-[height] promotes height, which the compositor cannot animate. will-change takes transform, opacity, filter or clip-path.",
    "transition-[margin-left] transitions margin-left, which runs layout on every frame. Animate transform, opacity, filter or clip-path, or use a layout animation.",
  ]);
});

test("leaves composited properties and a height bound to a measured variable", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="transition-[transform,opacity,filter] will-change-[transform]"><div className="h-(--collapsible-panel-height) transition-[height]" /><m.div animate={{ height: 20 }} /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads Motion props when motion is on", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        "<m.div animate={{ height: 20, opacity: 1 }} whileHover={{ scale: 1.1 }} initial={false}><Box animate={{ width: 1 }} /></m.div>",
      ),
    },
    { motion: true },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "animate animates height, which runs layout on every frame. Animate transform, opacity, filter or clip-path, or use a layout animation.",
  ]);
});
