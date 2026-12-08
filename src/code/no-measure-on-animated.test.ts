import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-measure-on-animated";

const page = (body: string) =>
  `export default function Fixture() {\n  const [ref, bounds] = useMeasure();\n  const [inner, { height }] = useMeasure();\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a measured element that is sized from the measurement", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div ref={ref} animate={{ height: bounds.height }} />",
        "<m.div ref={inner} style={{ height }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> is measured by ref and gets its height from that measurement in animate, so it measures the height it was just given. Put ref on an inner element and keep animate on this one.",
    "<m.div> is measured by ref and gets its height from that measurement in style, so it measures the height it was just given. Put ref on an inner element and keep style on this one.",
  ]);
});

test("leaves a ref on an inner element", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div animate={{ height: bounds.height }}><div ref={ref} /></m.div>",
        "<m.div ref={ref} animate={{ opacity: 1 }} />",
        "<m.div ref={other} animate={{ height: bounds.height }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
