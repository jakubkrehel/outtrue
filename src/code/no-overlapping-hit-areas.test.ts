import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-overlapping-hit-areas";
const path = "src/app/page.tsx";

const target =
  '<button className="relative after:absolute after:-inset-2">Edit</button>';
const pair = (classes: string, first = target, second = target) =>
  `<div className="${classes}">${first}${second}</div>`;

test("measures both outsets along the flex axis, including absolute hit spans", () => {
  const result = lint(rule, {
    [path]: page(
      [
        pair("flex gap-2"),
        pair(
          "inline-flex flex-col gap-y-1 gap-x-8",
          '<a href="/" className="relative"><span className="absolute -inset-y-2 inset-x-0" />Home</a>',
          "<button>Save</button>",
        ),
        pair(
          "flex gap-x-1",
          '<button className="relative before:absolute before:inset-[-6px]" />',
          "<button/>",
        ),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    "The hit area of <button> overlaps its neighbor by 8px. Leave 16px between the controls or reduce the horizontal insets.",
    expect.stringContaining(
      "overlaps its neighbor by 4px. Leave 8px between the controls or reduce the vertical insets.",
    ),
    expect.stringContaining("overlaps its neighbor by 2px."),
  ]);
});

test("recognizes the centered extension suggested by min-hit-area in Tailwind 3 and 4", () => {
  const small =
    '<button className="relative size-5 after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2" />';
  const prior = small.replace(
    "after:size-11 after:-translate-1/2",
    "after:w-11 after:h-11 after:-translate-x-1/2 after:-translate-y-1/2",
  );
  expect(
    lint(rule, {
      [path]: page(
        pair("flex gap-5", small, prior) + pair("flex gap-6", small, small),
      ),
    })[path],
  ).toStrictEqual([expect.stringContaining("overlaps its neighbor by 4px.")]);
});

test("leaves touching edges, spacing on the other axis and uncertain layouts alone", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          ...[
            "flex gap-4",
            "grid gap-1",
            "flex gap-2 justify-between",
            "flex flex-wrap gap-2",
            "flex gap-2 md:gap-6",
            "flex space-x-4",
            "flex gap-[var(--gap)]",
          ].map((row) => pair(row)),
          ...[
            "-inset-y-2",
            "-inset-x-2",
            "-inset-2 after:pointer-events-none",
            "-inset-2 after:content-none",
            "-inset-2 ms-auto",
            "-inset-2 after:w-2",
          ].map((utility) =>
            pair("flex gap-2", target.replace("-inset-2", utility)),
          ),
          pair("flex gap-1", "<button {...props} />"),
          pair("flex gap-1", "<button disabled />"),
          pair("flex gap-1", "<button className={props.className} />"),
          pair("flex gap-1", '<button className="absolute" />'),
          pair("flex", "<button />", "<button />"),
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual([]);
});

test("reads the project class function and spacing", () => {
  const markup = `<div className={cx("flex gap-[10px]")}>${target}${target}</div>`;
  expect(
    lint(rule, { [path]: page(markup) }, { functions: ["cx"], spacing: 3 })[
      path
    ],
  ).toStrictEqual([expect.stringContaining("overlaps its neighbor by 2px.")]);
});

test("uses the same gap and direction for important Tailwind utilities", () => {
  const result = lint(rule, {
    [path]: page(
      [
        pair("flex flex-col! gap-y-4"),
        pair("flex !gap-4"),
        pair("flex gap-4!"),
        pair("flex !flex-col gap-y-2!"),
        pair("flex flex-col! gap-y-2"),
        pair("flex gap-2!"),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("reduce the vertical insets"),
    expect.stringContaining("reduce the vertical insets"),
    expect.stringContaining("reduce the horizontal insets"),
  ]);
});
