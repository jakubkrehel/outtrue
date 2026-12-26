import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-measure-on-animated";

const page = (body: string) =>
  `export default function Fixture() {\n  const [ref, bounds] = useMeasure();\n  const [inner, { height }] = useMeasure();\n  const [panel, { height: measured = 0 }] = useMeasure();\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a measured element that is sized from the measurement", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div ref={ref} animate={{ height: bounds.height }} />",
        "<m.div ref={inner} style={{ height }} />",
        "<m.div ref={panel} animate={{ height: open ? measured : 0 }} />",
        "<m.div ref={ref} style={{ width: bounds?.width }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> is measured by ref and gets its height from that measurement in animate, so it measures the height it was just given. Put ref on an inner element and keep animate on this one.",
    "<m.div> is measured by ref and gets its height from that measurement in style, so it measures the height it was just given. Put ref on an inner element and keep style on this one.",
    "<m.div> is measured by ref and gets its height from that measurement in animate, so it measures the height it was just given. Put ref on an inner element and keep animate on this one.",
    "<m.div> is measured by ref and gets its width from that measurement in style, so it measures the width it was just given. Put ref on an inner element and keep style on this one.",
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

test("leaves a size taken from the other dimension or from another value", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<div ref={ref} style={{ height: (bounds.width * 9) / 16 }} />",
        "<m.div ref={ref} animate={{ width: bounds.height }} />",
        "<m.div ref={inner} animate={{ height: item.height, width: height }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads namespaced names, valueless attributes and an empty file", () => {
  const result = lint(rule, {
    "src/app/empty.tsx": "",
    "src/app/page.tsx": page(
      '<svg:g xlink:href="#a" ref={ref} style><m.div ref animate /></svg:g>',
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a ref or a size that names something else in its scope", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { useRef } from "react";',
      "",
      "export function Panel() {",
      "  const [ref, { height }] = useMeasure();",
      "  return (",
      "    <m.div animate={{ height }}>",
      "      <div ref={ref}>",
      "        {items.map((ref) => <m.div ref={ref} style={{ height }} key={ref} />)}",
      "      </div>",
      "    </m.div>",
      "  );",
      "}",
      "",
      "export function Bar({ bounds }: { bounds: { height: number } }) {",
      "  const ref = useRef<HTMLDivElement>(null);",
      "  const height = 40;",
      "  return <m.div ref={ref} animate={{ height }} style={{ height: bounds.height }} />;",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a size that a condition hands back to the content", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.button ref={inner} animate={{ height: loading ? height : "auto" }} />',
        "<div ref={ref} style={{ height: open && bounds.height }} />",
        "<div ref={ref} style={{ width: open ? bounds.width : undefined }} />",
        '<m.div ref={ref} animate={{ height: bounds.height > 0 ? bounds.height : "auto" }} />',
        '<m.div ref={ref} animate={{ height: bounds.height || "auto" }} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> is measured by ref and gets its height from that measurement in animate, so it measures the height it was just given. Put ref on an inner element and keep animate on this one.",
    "<m.div> is measured by ref and gets its height from that measurement in animate, so it measures the height it was just given. Put ref on an inner element and keep animate on this one.",
  ]);
});

test("leaves loop and catch bindings that shadow measured bounds", () => {
  const result = lint(rule, {
    "src/page.tsx": `function Page() {
    const [ref, bounds] = useMeasure();
    for (const bounds of items) { render(<div ref={ref} style={{height:bounds.height}} />); }
    try { run(); } catch (bounds) { return <div ref={ref} style={{height:bounds.height}} />; }
  }`,
  });
  expect(result["src/page.tsx"]).toStrictEqual([]);
});
