import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-w-screen";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const wide = (written: string, fix: string) =>
  `${written} is the viewport width with the scrollbar included, so the page scrolls sideways wherever scrollbars take up space. Write ${fix}, or clip the overflow on a parent.`;

test("reports a viewport width that can overflow", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="w-screen bg-black" />',
        '<main className="flex"><div className="min-w-[100vw]" /></main>',
        '<motion.div className="w-dvw" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    wide("w-screen", "w-full"),
    wide("min-w-[100vw]", "min-w-full"),
    wide("w-dvw", "w-full"),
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
        '<div className="overflow-y-auto"><div className="w-screen" /></div>',
        '<div className="fixed inset-0"><div className="w-screen" /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a viewport width that a breakpoint replaces", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="grid w-screen gap-px p-2 sm:w-48" />',
        '<div className="max-h-[50vh] w-screen overflow-y-scroll sm:w-auto" />',
        '<div className="w-screen md:max-w-md" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a viewport width on a component or inside one", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<DialogContent className="w-screen" />',
        '<Popover content={<div className="grid w-screen gap-px p-2" />} />',
        '<Sheet><div className="w-screen" /></Sheet>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a namespaced or member element without failing", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<svg:g className="w-screen" />',
        '<Command.List className="w-screen" />',
        '<div hidden className="w-screen" />',
      ].join("\n      "),
    ),
    "src/app/empty.tsx": "",
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    wide("w-screen", "w-full"),
  ]);
  expect(result["src/app/empty.tsx"] ?? []).toHaveLength(0);
});

test("names the class as written, important marker included", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="w-screen!" />\n      <div className="!min-w-screen" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    wide("w-screen!", "w-full!"),
    wide("!min-w-screen", "!min-w-full"),
  ]);
});

test("leaves a viewport width that a style caps or a dialog, popover or paint containment holds", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="w-screen" style={{ maxWidth: "100%" }} />',
        '<div className="w-screen" style={{ position: "fixed" }} />',
        '<dialog><div className="w-screen" /></dialog>',
        '<div popover="auto"><div className="w-screen" /></div>',
        '<div className="contain-paint"><div className="w-screen" /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
