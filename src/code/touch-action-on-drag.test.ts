import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/touch-action-on-drag";

const page = (body: string) =>
  `import { m } from "motion/react";\n\nexport default function Fixture(props: { on: () => void; style: object }) {\n  const { on } = props;\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n\nexport const used = m;\n`;

test("reports an element that follows a drag with no touch-action", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="grid gap-5" onMouseMove={on} onTouchMove={on} />',
        "<m.div onPointerDown={on} onPointerMove={on} />",
        '<div className="cursor-ns-resize" onPointerDown={on} />',
        "<m.div onPan={on} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<div> follows a drag with onTouchMove and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
    "<m.div> follows a drag with onPointerMove and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
    "<div> follows a drag with onPointerDown and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
    "<m.div> follows a drag with onPan and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
  ]);
});

test("leaves hover tracking, set touch-action and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<div onPointerMove={on} />",
        "<button onPointerDown={on} />",
        '<div className="cursor-grab" onClick={on} />',
        '<div className="touch-none" onTouchMove={on} />',
        '<div className="md:touch-pan-y" onPointerDown={on} onPointerMove={on} />',
        '<div style={{ touchAction: "none" }} onTouchMove={on} />',
        "<div style={props.style} onTouchMove={on} />",
        "<div {...props} onTouchMove={on} />",
        "<m.div drag onPointerDown={on} onPointerMove={on} />",
        "<Slider onPointerDown={on} onPointerMove={on} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
