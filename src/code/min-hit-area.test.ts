import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/min-hit-area";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

test("reports a button or link sized under 24px", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="size-4" aria-label="Close" />',
        '<a className="h-5 w-8" href="/" aria-label="Home" />',
        '<button className="size-[18px]" aria-label="Edit" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "size-4 makes this <button> 16px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2.",
    "h-5 w-8 makes this <a> 20px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2.",
    "size-[18px] makes this <button> 18px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2.",
  ]);
});

test("leaves a target that is large enough, extended or not known", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="size-6" aria-label="Close" />',
        '<button className="relative size-4 after:absolute after:size-11" aria-label="Close" />',
        '<button className="size-4 p-2" aria-label="Close" />',
        '<button className="size-4 md:size-8" aria-label="Close" />',
        '<button className="h-4 w-full" aria-label="Close" />',
        '<button className="h-4" aria-label="Close" />',
        '<button className={cn("size-4", props.className)} aria-label="Close" />',
        '<button className="size-4" {...props} aria-label="Close" />',
        '<span className="size-4" />',
        '<Button className="size-4" aria-label="Close" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("takes the minimum size and the spacing scale as options", () => {
  const result = lint(
    rule,
    { [path]: page('<button className="size-10" aria-label="Close" />') },
    { size: 44, spacing: 4 },
  );

  expect(result[path]).toStrictEqual([
    "size-10 makes this <button> 40px, under the 44px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2.",
  ]);
});
