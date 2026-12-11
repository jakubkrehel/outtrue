import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/valid-transition-list";

const page = (classes: string) =>
  `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

test("reports a list split by a space, and fixes it", () => {
  const code = page("flex hover:transition-[transform, opacity] duration-200");
  const result = lint(rule, { "src/app/page.tsx": code });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "hover:transition-[transform, opacity] has a space in its list, so Tailwind reads it as separate classes and writes no CSS. Write hover:transition-[transform,opacity].",
  ]);

  expect(fixed(rule, code)).toContain(
    'className="flex hover:transition-[transform,opacity] duration-200"',
  );
});

test("leaves the fix out of a class string that holds an entity", () => {
  const code = page("transition-[transform, opacity] &amp; [&>svg]:size-4");

  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toHaveLength(1);
  expect(fixed(rule, code)).toBe(code);
  expect(
    fixed(rule, page("transition-[transform, opacity] [&>svg]:size-4")),
  ).toContain('className="transition-[transform,opacity] [&>svg]:size-4"');
});

test("reports a Tailwind name and a misspelt property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "transition-[transform,colors] will-change-[trasnform]",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-[transform,colors] lists colors, which is a Tailwind name and not a CSS property, so the browser ignores it. Write color,background-color,border-color.",
    "will-change-[trasnform] lists trasnform, which is not a CSS property, so the browser ignores it. Write transform.",
  ]);
});

test("leaves valid lists, variables and typed values", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "transition-[transform,opacity,grid-template-rows] transition-[var(--list)] transition-[--list] will-change-[transform,filter] transition-[color,scale,translate] transition-[stroke-dashoffset,mask-position] transition-[--opacity] will-change-[-webkit-transform]",
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
