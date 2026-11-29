import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

test("reports longhand classes", () => {
  const result = lint("prefer-shorthand", {
    "src/app/page.tsx":
      'export default function Fixture({ wide }: { wide: boolean }) {\n  return (\n    <div className={`flex ${wide ? "p-4" : "p-2"}`}>\n      <span className="h-4 w-4 h-screen z-[999]" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use size-4");

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use h-dvh");

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("arbitrary z-index");
});

test("accepts the shorthands", () => {
  const result = lint("prefer-shorthand", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <span className="size-4 h-dvh z-10" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("turns each check off on its own", () => {
  const result = lint(
    "prefer-shorthand",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return (\n    <span className="h-4 w-4 h-screen z-[999]" />\n  );\n}\n',
    },
    { dvh: false, zIndex: false },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use size-4");
});

test("fixes a square and leaves the classes around it", () => {
  expect(
    fixed(
      "prefer-shorthand",
      'export default function Fixture() {\n  return <div className={cn("flex h-4 shrink-0 w-4 p-2", "md:w-6 md:h-6")} />;\n}\n',
    ),
  ).toContain('cn("flex shrink-0 size-4 p-2", "md:size-6")');
});

test("keeps the line breaks between the classes it fixes", () => {
  expect(
    fixed(
      "prefer-shorthand",
      'export default function Fixture() {\n  return <div className="flex w-4\n    p-2\n    h-4" />;\n}\n',
    ),
  ).toContain('className="flex size-4\n    p-2"');
});

test("reports a square it cannot safely fix and leaves it as written", () => {
  for (const classes of [
    "w-card h-card",
    "w-lh h-lh",
    "w-sm h-sm",
    "size-8 w-4 h-4",
    "h-[36px] w-4 h-4",
  ]) {
    const code = `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

    expect(fixed("prefer-shorthand", code)).toBe(code);

    expect(
      lint("prefer-shorthand", { "src/app/page.tsx": code })[
        "src/app/page.tsx"
      ]?.join("\n"),
    ).toContain("is a square");
  }
});

test("fixes a square of every value size- takes", () => {
  expect(
    fixed(
      "prefer-shorthand",
      'export default function Fixture() {\n  return (\n    <div className={cn("w-1/2 h-1/2", "w-[10px] h-[10px]", "w-full h-full", "w-0.5 h-0.5", "size-8 md:w-px md:h-px")} />\n  );\n}\n',
    ),
  ).toContain(
    'cn("size-1/2", "size-[10px]", "size-full", "size-0.5", "size-8 md:size-px")',
  );
});
