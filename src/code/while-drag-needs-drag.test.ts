import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/while-drag-needs-drag";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports whileDrag with no drag", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div whileDrag={{ scale: 1.05 }} />",
        '<motion.li whileDrag="dragging" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> has whileDrag and no drag prop, so it never runs. Add drag, or remove whileDrag.",
    "<motion.li> has whileDrag and no drag prop, so it never runs. Add drag, or remove whileDrag.",
  ]);
});

test("leaves an element that drags, or that drag controls start", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div drag whileDrag={{ scale: 1.05 }} />",
        '<m.div drag="x" whileDrag={{ scale: 1.05 }} />',
        "<m.div {...props} whileDrag={{ scale: 1.05 }} />",
        "<m.div dragControls={controls} whileDrag={{ scale: 1.05 }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a component that may set drag itself", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "{items.map((item) => (<Reorder.Item key={item} value={item} whileDrag={{ scale: 1.02 }}>{item}</Reorder.Item>))}",
        "<DraggableCard whileDrag={{ scale: 1.05 }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads namespaced names, valueless attributes and an empty file", () => {
  const result = lint(rule, {
    "src/app/empty.tsx": "",
    "src/app/page.tsx": page(
      '<svg:g whileDrag xlink:href="#a"><m.div drag whileDrag /></svg:g>',
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a local m component unrelated to Motion", () => {
  expect(
    lint("outtrue/while-drag-needs-drag", {
      "src/app/page.tsx":
        'import { m } from "./charts"; export const figure = <m.div whileDrag="hover" />;',
    })["src/app/page.tsx"],
  ).toStrictEqual([]);
});
