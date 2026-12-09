import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-transition-all";

const page = (classes: string) =>
  `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

test("names the one group that changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page("rounded-xl transition-all hover:bg-gray-200"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only colors changes here, so write transition-colors.",
  ]);
});

test("names transition when several groups change", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "md:transition-all hover:bg-gray-200 active:scale-95",
    ),
  });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "Write transition, which covers colors, opacity, shadow and transform.",
  );
});

test("lists the choices when nothing in the string changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page("transition-all hover:border-2"),
  });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "Name what changes: transition-colors",
  );
});

test("leaves the named transitions", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "transition transition-colors transition-[opacity,scale] transition-none",
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a shared constant at every site that uses it", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { cn } from "@/lib/cn";\n\nconst lift = "hover:scale-105";\n\nexport default function Fixture() {\n  return (\n    <section>\n      <a className={cn("transition-all", lift)} />\n      <b className={cn("transition-all", lift)} />\n    </section>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
  ]);
});
