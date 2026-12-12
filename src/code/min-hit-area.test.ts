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
    "size-4 makes this <button> 16px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
    "h-5 w-8 makes this <a> 20px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
    "size-[18px] makes this <button> 18px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
  ]);
});

test("leaves relative out of the fix for a target that is already positioned", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full" aria-label="Remove image" />',
        '<button className="relative size-4" aria-label="Close" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "size-5 makes this <button> 20px, under the 24px a target needs. Keep it that size and extend the hit area: after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
    "size-4 makes this <button> 16px, under the 24px a target needs. Keep it that size and extend the hit area: after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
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

test("leaves a hit area extended through an arbitrary variant or a child", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="relative size-5 [&::after]:absolute [&::after]:-top-3 [&::after]:-right-3 [&::after]:-bottom-3 [&::after]:-left-3" aria-label="Close" />',
        '<button className="relative size-5" aria-label="Close">',
        '  <span className="absolute -inset-3" />',
        "  <svg aria-hidden />",
        "</button>",
        '<a className="relative size-4" href="/" aria-label="Home">',
        '  <span className="absolute inset-[-10px]" />',
        "</a>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports a target whose child does not take clicks", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="relative size-5" aria-label="Close">',
        '  <span className="pointer-events-none absolute -inset-3 blur-md" />',
        "</button>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(1);
});

test("takes the minimum size and the spacing scale as options", () => {
  const result = lint(
    rule,
    { [path]: page('<button className="size-10" aria-label="Close" />') },
    { size: 44, spacing: 4 },
  );

  expect(result[path]).toStrictEqual([
    "size-10 makes this <button> 40px, under the 44px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
  ]);
});

test("writes the extended hit area in steps of the spacing scale", () => {
  const result = lint(
    rule,
    { [path]: page('<button className="size-2" aria-label="Close" />') },
    { spacing: 8 },
  );

  expect(result[path]).toStrictEqual([
    "size-2 makes this <button> 16px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-6 after:-translate-1/2. Shrink the ::after where it would overlap another target.",
  ]);
});

test("leaves a target whose size Solid's classList may change", () => {
  const result = lint(rule, {
    [path]: page(
      '<button className="size-4" classList={{ "size-8": Boolean(props.message) }} aria-label="Close" />',
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("writes classes that exist on the project's Tailwind 3", () => {
  const button = page('<button className="size-5" aria-label="Remove" />');
  const on = (tailwindcss: string) =>
    lint(rule, {
      "package.json": JSON.stringify({ devDependencies: { tailwindcss } }),
      [path]: button,
    })[path];

  expect(on("^3.4.4")).toStrictEqual([
    "size-5 makes this <button> 20px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2. Shrink the ::after where it would overlap another target.",
  ]);
  expect(on("3.3.0")).toStrictEqual([
    "size-5 makes this <button> 20px, under the 24px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2. Shrink the ::after where it would overlap another target.",
  ]);
  expect(on("^4.1.0")?.[0]).toContain("after:size-11 after:-translate-1/2.");
});

test("leaves a target sized to nothing, which is hidden rather than small", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="size-0 overflow-hidden" aria-label="Skip" />',
        '<a className="h-0 w-0" href="#main">Skip</a>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});
