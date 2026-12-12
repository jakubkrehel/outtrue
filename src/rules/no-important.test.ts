import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports the important modifier", () => {
  const result = lint("no-important", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="!mt-0 md:mb-2! p-4" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "!mt-0 forces a style",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "md:mb-2! forces a style",
  );
});

test("accepts a class the allow option lists", () => {
  const result = lint(
    "no-important",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return (\n    <div className="[--size:80px]!" />\n  );\n}\n',
    },
    {
      allow: ["^\\[--size:"],
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a class that switches Shiki's inline colors", () => {
  const result = lint("no-important", {
    "src/app/code-block.tsx":
      'export default function Fixture() {\n  return (\n    <pre className="mt-0! dark:!bg-[var(--shiki-dark-bg)] dark:[&_span]:text-(color:--shiki-dark)! dark:[&_span]:[font-style:var(--shiki-dark-font-style)]!" />\n  );\n}\n',
  });

  expect(result["src/app/code-block.tsx"]).toStrictEqual([
    "mt-0! forces a style with !important. Change the class it is fighting, or add a variant to the component.",
  ]);
});
