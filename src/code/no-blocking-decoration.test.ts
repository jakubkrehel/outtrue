import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-blocking-decoration";
const path = "src/app/page.tsx";

const button = "<button>Play</button>";
const overlay = '<span aria-hidden="true" className="absolute inset-0" />';
const wrapper = (content: string) =>
  `<div className="relative">${content}</div>`;

test("points at the decorative layer covering a control", () => {
  const result = lint(rule, {
    [path]: page(
      [
        wrapper(button + overlay),
        wrapper(
          '<a href="/">Home</a><div className="absolute inset-0 bg-linear-to-t from-black/50" />',
        ),
        wrapper(
          '<input /><span aria-hidden={true} className="absolute inset-0" />',
        ),
        wrapper(button + '<div className="absolute inset-0 bg-black/10" />'),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    "This absolute inset-0 layer covers <button>. Add pointer-events-none to <span> so clicks reach the control.",
    expect.stringContaining("covers <a>. Add pointer-events-none to <div>"),
    expect.stringContaining("covers <input>"),
    expect.stringContaining(
      "covers <button>. Add pointer-events-none to <div>",
    ),
  ]);
});

test("leaves backgrounds, click targets and layers with uncertain stacking alone", () => {
  const result = lint(rule, {
    [path]: page(
      [
        ...[
          "pointer-events-none",
          "-z-10",
          "md:pointer-events-none",
          "w-4",
          "-translate-x-2",
        ].map((value) =>
          wrapper(button + overlay.replace("inset-0", "inset-0 " + value)),
        ),
        ...[
          "onClick={close}",
          "role='button'",
          "{...props}",
          'style={{pointerEvents:"none"}}',
        ].map((extra) =>
          wrapper(button + overlay.replace("/>", extra + " />")),
        ),
        wrapper(overlay + button),
        wrapper('<button className="relative z-10" />' + overlay),
        wrapper("<button disabled />" + overlay),
        wrapper("<button className={props.className} />" + overlay),
        wrapper(button + overlay.replace('aria-hidden="true"', "")),
        wrapper(button + overlay.replace("/>", ">Content</span>")),
        wrapper("<img />" + overlay),
        `<div>${button}${overlay}</div>`,
        `<button className="relative">Click${overlay}</button>`,
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});

test("reads configured class functions", () => {
  const body = wrapper(
    button + '<span aria-hidden="true" className={cx("absolute inset-0")} />',
  );
  expect(
    lint(rule, { [path]: page(body) }, { functions: ["cx"] })[path],
  ).toHaveLength(1);
});

test("leaves grid placement and zero-area decoration to the browser", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="relative grid grid-cols-2"><button className="col-start-2">Click</button><span aria-hidden="true" className="absolute inset-0 col-start-1 col-end-2" /></div>',
        `<div className="relative h-0 overflow-visible">${button}${overlay}</div>`,
        `<div className="relative w-[0px]">${button}${overlay}</div>`,
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});
