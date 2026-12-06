import { describe, expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const CLASSES = "mt-[16px] rounded-none text-gray-900";

const FRAMEWORKS = {
  preact: (attribute: string) =>
    `import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return <Button ${attribute}="${CLASSES}">Save</Button>;\n}\n`,
  qwik: (attribute: string) =>
    `import { component$ } from "@builder.io/qwik";\nimport { Button } from "@/design-system/components/button";\n\nexport default component$(() => {\n  return <Button ${attribute}="${CLASSES}">Save</Button>;\n});\n`,
  solid: (attribute: string) =>
    `import type { Component } from "solid-js";\nimport { Button } from "@/design-system/components/button";\n\nconst Fixture: Component = () => (\n  <Button ${attribute}="${CLASSES}">Save</Button>\n);\n\nexport default Fixture;\n`,
};

describe.each(Object.entries(FRAMEWORKS))("%s", (_framework, fixture) => {
  test.each(["no-raw-values", "semantic-tokens-only"])(
    "%s reads class the same as className",
    (rule) => {
      const withClass = lint(rule, { "src/app/page.tsx": fixture("class") });
      const withClassName = lint(rule, {
        "src/app/page.tsx": fixture("className"),
      });

      expect(withClass["src/app/page.tsx"]).not.toHaveLength(0);

      expect(withClass).toStrictEqual(withClassName);
    },
  );

  test("layout-only-classname names the class attribute", () => {
    const result = lint("layout-only-classname", {
      "src/app/page.tsx": fixture("class"),
    });

    expect(result["src/app/page.tsx"]).toStrictEqual([
      "class on <Button> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-none, text-gray-900 restyle the component. Use a prop, or add a variant in @/design-system/components/button.",
    ]);
  });
});
