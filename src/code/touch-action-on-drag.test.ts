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

test("leaves an element inside one that sets touch-action", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="touch-none select-none"><div className="cursor-grab" onPointerDown={on} /></div>',
        '<m.div drag="x"><div onPointerDown={on} onPointerMove={on} /></m.div>',
        '<div style={{ touchAction: "pan-y" }}><canvas onTouchMove={on} /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports one handler for every pointer event", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "<canvas onPointerDown={props.pointer} onPointerMove={props.pointer} onPointerUp={props.pointer} />",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<canvas> follows a drag with onPointerMove and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
  ]);
});

test("reports an element inside one whose touch-action still pans", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<main className="touch-manipulation"><canvas onTouchMove={on} /></main>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<canvas> follows a drag with onTouchMove and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
  ]);
});

test("leaves a move handler that ends the gesture, an element that scrolls and a field", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<li onTouchEnd={props.cancel} onTouchMove={props.cancel} onTouchStart={on}>Message</li>",
        "<div onPointerDown={on} onPointerLeave={props.cancel} onPointerMove={props.cancel} />",
        '<div className="flex overflow-x-auto" onPointerDown={on} onPointerMove={props.move} />',
        '<input onPointerDown={on} onPointerMove={props.move} type="range" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads namespaced names, valueless attributes and an empty file", () => {
  const result = lint(rule, {
    "src/app/empty.tsx": "",
    "src/app/page.tsx": page(
      '<svg:g onTouchMove={on} xlink:href="#a"><div className="touch-none" onTouchMove style /></svg:g>',
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a file that imports a stylesheet, which can set touch-action", () => {
  const result = lint(rule, {
    "src/components/slider.tsx": [
      'import "./slider.css";',
      "",
      "export function Slider(props: { on: () => void }) {",
      '  return <div className="slider-thumb" onPointerDown={props.on} onPointerMove={props.on} />;',
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/components/slider.tsx"]).toHaveLength(0);
});

test("leaves Motion's pinch and a touch-action written beside a class it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div pinch onPan={on} />",
        "<m.div pinch><div onPointerDown={on} onPointerMove={on} /></m.div>",
        '<div className={`relative touch-pan-y ${props.className}`}><button className="cursor-grab" onPointerDown={on} /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a move handler that only blocks the event or cancels a long press", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      "export function Tool(props: { open: () => void }) {",
      "  const cancel = () => clearTimeout(timer);",
      "  const onPointerMove = (event: PointerEvent) => {",
      "    if (Math.hypot(event.movementX, event.movementY) > 6) {",
      "      cancel();",
      "    }",
      "  };",
      "  return (",
      "    <section>",
      "      <button onPointerDown={props.open} onPointerMove={onPointerMove} onPointerUp={cancel} />",
      "      <button onPointerDown={(event) => event.stopPropagation()} onPointerMove={(event) => event.stopPropagation()} />",
      "    </section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element that takes no pointer events until it turns them back on", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="pointer-events-none absolute inset-0" onPointerDown={on} onPointerMove={on}><div className="pointer-events-auto touch-none" /></div>',
        '<button className="pointer-events-none group-data-[open]:pointer-events-auto" onPointerDown={on} onPointerMove={on} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<button> follows a drag with onPointerMove and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.",
  ]);
});

test("reads dashed touch-action and nested configured ancestor classes", () => {
  const path = "src/app/page.tsx";
  const code = page(`
    <div onTouchMove={on} style={{"touch-action":"none"}} />
    <div style={{"touch-action":"pan-y"}}><div onPan={on} /></div>
    <div className={cx(cx("touch-none"))}><div onPan={on} /></div>
  `);
  expect(lint(rule, { [path]: code }, { functions: ["cx"] })[path]).toEqual([]);
});
