import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-clipped-focus";
const path = "src/app/page.tsx";

function control(outer: string, inner: string, extra = "") {
  return `<div className="${outer}"><button ${extra} className="${inner}">Open</button></div>`;
}
const ring = "focus-visible:ring-2 focus-visible:ring-offset-2";
test("compares visible ring and outline extents with padding on the clipped edge", () => {
  const result = lint(rule, {
    [path]: page(
      [
        control("overflow-hidden", ring),
        control("flex items-center overflow-hidden", "focus-visible:ring-2"),
        control(
          "flex flex-col overflow-y-clip pt-px",
          "focus:outline-2 focus:outline-offset-2",
        ),
        control("overflow-x-hidden px-0.5", "w-full focus-visible:ring-[3px]"),
        '<div className="flex overflow-hidden justify-end py-2"><a href="/" className="focus:ring-2">Home</a></div>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    "focus-visible:ring-2 extends 4px outside <button>, but <div> clips it after 0px. Leave at least 4px of padding on the clipping edge or draw the focus indicator inside the control.",
    expect.stringContaining("focus-visible:ring-2 extends 2px"),
    expect.stringContaining(
      "focus:outline-2 extends 4px outside <button>, but <div> clips it after 1px.",
    ),
    expect.stringContaining("focus-visible:ring-[3px] extends 3px"),
    expect.stringContaining("focus:ring-2 extends 2px outside <a>"),
  ]);
});

test("leaves inset or contained focus, uncertain placement and unfocusable elements alone", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          ...[
            "overflow-hidden p-1",
            "overflow-clip px-2",
            "overflow-visible",
            "overflow-hidden grid",
            "overflow-hidden flex items-center justify-center",
            "overflow-y-hidden flex items-center",
            "overflow-hidden flex flex-col items-center py-1",
            "overflow-hidden md:p-4",
            "overflow-hidden focus-within:overflow-visible",
            "overflow-y-auto",
          ].map((row) => control(row, ring)),
          control("overflow-hidden", ring, "tabIndex={tabIndex}"),
          ...[
            "focus-visible:ring-2 focus-visible:ring-inset",
            "focus:outline-2 focus:-outline-offset-2",
            "focus:ring-blue-500",
            "focus:ring-0",
            "focus:ring-2 m-1",
            "focus:ring-2 absolute",
            "focus:ring-2 md:focus:ring-0",
            "ring-2",
          ].map((value) => control("overflow-hidden", value)),
          ...["disabled", "tabIndex={-1}", "{...props}"].map((extra) =>
            control("overflow-hidden", ring, extra),
          ),
          '<div className="overflow-hidden"><span>Start</span><button className="focus:ring-2">Save</button></div>',
          '<div className="overflow-hidden"><input type="hidden" className="focus:ring-2" /></div>',
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual([]);
});

test("uses configured class functions and spacing to measure padding", () => {
  expect(
    lint(
      rule,
      {
        [path]: page(
          `<div className="overflow-hidden p-1"><button className={cx("${ring}")} /></div>`,
        ),
      },
      { functions: ["cx"], spacing: 3 },
    )[path],
  ).toStrictEqual([expect.stringContaining("clips it after 3px.")]);
});

test("skips reordered, centered and width-constrained children", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex w-64 gap-4 py-4 overflow-hidden"><button className="focus-visible:ring-2">Save</button><span className="order-first w-12 shrink-0" /></div>',
        '<div className="flex w-64 gap-4 py-4 overflow-hidden"><button className="focus-visible:ring-2">Save</button><span style={{ order: -1 }} /></div>',
        control(
          "flex flex-col items-center w-96 py-4 overflow-hidden",
          "w-full max-w-24 focus-visible:ring-2",
        ),
        control(
          "flex flex-col! items-center justify-center overflow-hidden",
          ring,
        ),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});

test("an offset cannot make a zero-width indicator visible", () => {
  const result = lint(rule, {
    [path]: page(
      [
        control(
          "overflow-hidden",
          "focus-visible:outline-0 focus-visible:outline-offset-2",
        ),
        control(
          "overflow-hidden",
          "focus:outline-[0px] focus:outline-offset-4",
        ),
        control("overflow-hidden", "focus:ring-0 focus:ring-offset-2"),
        control(
          "overflow-hidden",
          "focus-visible:outline-0 focus-visible:outline-offset-2 focus-visible:ring-2",
        ),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("focus-visible:ring-2 extends 2px"),
  ]);
});
