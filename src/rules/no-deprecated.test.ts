import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

test("reports deprecated components, props and imports", () => {
  const result = lint(
    "no-deprecated",
    {
      "src/app/page.tsx":
        'import OldCard from "@/old/card";\nimport Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <OldCard>\n      <Button color="red">Save</Button>\n    </OldCard>\n  );\n}\n',
    },
    {
      components: {
        OldCard: "Card",
      },
      imports: {
        "@/old/card": "@/design-system/components/card",
      },
      props: {
        "Button.color": "variant",
      },
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "@/old/card is deprecated",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<OldCard> is deprecated. Use Card",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "color on <Button> is deprecated. Use variant",
  );
});

test("fixes a deprecated import path", () => {
  expect(
    fixed(
      "no-deprecated",
      'import { Button } from "@/components/old-button";\n\nexport default Button;\n',
      { imports: { "@/components/old-button": "@/components/ui/button" } },
    ),
  ).toContain('from "@/components/ui/button";');
});

test("reports a deprecated path in a re-export and a dynamic import", () => {
  const options = {
    imports: { "@/old/card": "@/design-system/components/card" },
  };
  const result = lint(
    "no-deprecated",
    {
      "src/app/cards.ts":
        'export { OldCard } from "@/old/card";\nexport * from "@/old/card";\n\nexport const load = () => import("@/old/card");\n',
    },
    options,
  );

  expect(result["src/app/cards.ts"]).toStrictEqual([
    "@/old/card is deprecated. Import from @/design-system/components/card.",
    "@/old/card is deprecated. Import from @/design-system/components/card.",
    "@/old/card is deprecated. Import from @/design-system/components/card.",
  ]);

  expect(
    fixed("no-deprecated", 'export { OldCard } from "@/old/card";\n', options),
  ).toBe('export { OldCard } from "@/design-system/components/card";\n');
});

test("reads member, namespaced and bare elements and an empty file", () => {
  const result = lint(
    "no-deprecated",
    {
      "src/app/empty.tsx": "",
      "src/app/page.tsx":
        'import { Dialog } from "@/design-system/components/dialog";\n\nexport default function Fixture(props: object) {\n  return (\n    <svg:svg xlink:href="#a">\n      <Dialog.Content open {...props} />\n      <input disabled />\n    </svg:svg>\n  );\n}\n',
    },
    {
      components: { "Dialog.Content": "Dialog.Popup" },
      props: { "Dialog.Content.open": "defaultOpen" },
    },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Dialog.Content> is deprecated. Use Dialog.Popup.",
    "open on <Dialog.Content> is deprecated. Use defaultOpen.",
  ]);

  expect(result["src/app/empty.tsx"]).toHaveLength(0);
});

test("only deprecates names the project mapped itself", () => {
  const code =
    'import thing from "constructor"; export const el = <toString />;';
  expect(
    lint("no-deprecated", { "src/page.tsx": code })["src/page.tsx"],
  ).toEqual([]);
  expect(fixed("no-deprecated", code)).toBe(code);
  expect(
    fixed("no-deprecated", code, { imports: { constructor: "builder" } }),
  ).toBe(code.replace("constructor", "builder"));
});

test("quotes replacement paths with apostrophes, quotes and backslashes", () => {
  const path = `./Baker's/"Card"\\item`;
  const code = `import Card from './old'; export { Name } from "./old"; const lazy = import('./old');`;
  expect(fixed("no-deprecated", code, { imports: { "./old": path } })).toBe(
    code.replaceAll(/['"]\.\/old['"]/g, JSON.stringify(path)),
  );
});
