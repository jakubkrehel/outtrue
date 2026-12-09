import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/input-16px-on-mobile";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

test("reports a field whose text is under 16px on small screens", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="h-9 text-sm" type="email" />',
        '<textarea className="text-xs" />',
        '<select className="text-[13px]"><option>One</option></select>',
        '<input className="text-[0.875rem]" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "text-sm makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-sm, which keeps 16px on small screens.",
    "text-xs makes this <textarea> 12px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-xs, which keeps 16px on small screens.",
    "text-[13px] makes this <select> 13px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-[13px], which keeps 16px on small screens.",
    "text-[0.875rem] makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-[0.875rem], which keeps 16px on small screens.",
  ]);
});

test("leaves a field that is 16px on small screens or that it cannot read", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="text-base sm:text-sm" />',
        '<input className="text-base" />',
        '<input className="h-9" />',
        '<input className="text-sm max-sm:text-base" />',
        '<input className="text-sm pointer-coarse:text-base" />',
        '<input className="text-body-sm" />',
        '<input className="text-sm text-gray-500 md:text-sm" type="checkbox" />',
        '<input className="text-sm" type="range" />',
        '<input className={cn("text-sm", props.className)} />',
        '<input className="text-sm" {...props} />',
        '<Input className="text-sm" />',
        '<p className="text-sm">Text</p>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});
