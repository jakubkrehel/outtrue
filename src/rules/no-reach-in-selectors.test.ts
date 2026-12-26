import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a class that styles the inside of a primitive", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button className="ml-2 [&_svg]:size-4 *:rounded-none">Save</Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "[&_svg]:size-4 on <Button>",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "*:rounded-none on <Button>",
  );
});

test("lets a primitive style its own inside", () => {
  const result = lint(
    "no-reach-in-selectors",
    {
      "src/components/ui/button.tsx":
        'export default function Button({ className }: { className?: string }) {\n  return (\n    <button className="[&_svg]:size-4 [&_svg]:pointer-events-none" />\n  );\n}\n',
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/components/ui/button.tsx"]).toHaveLength(0);
});

test("leaves a variant that only targets the component itself", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <Button className="[&:hover]:opacity-50 [&.active]:mt-2 [&[data-state=open]]:mt-2 [&:not(:disabled)]:mt-2 [&:has(>img)]:mt-2 [&.is\\_active]:mt-2" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a variant with a combinator", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <Button className="[&_svg]:size-4 [&>span]:mt-2 [&_[data-slot=icon]]:mt-2 md:[&:hover_svg]:mt-2 *:mt-2 [:is(&)_svg]:mt-2" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(6);
});

test("leaves a variant that styles a sibling or the component itself", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <Button className="[&+p]:mt-2 [&~p]:mt-2 [&+&]:mt-2 [&~&]:ml-2 [&_&]:mt-4 [&~*_svg]:size-4" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a variant that styles the component by what holds it", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import { Kbd } from "@/design-system/components/kbd";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Kbd className="[[data-slot=tooltip-content]_&]:mt-1 [.dark_&]:mt-2 dark:[[dir=rtl]_&]:mt-3 [.group>&]:mt-4">\n        K\n      </Kbd>\n      <Kbd className="[.dark_&_svg]:size-4">K</Kbd>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "[.dark_&_svg]:size-4 on <Kbd> styles the inside of the component from outside. Add a prop or a variant in @/design-system/components/kbd.",
  ]);
});

test("distinguishes spaces before sibling and child combinators", () => {
  const file = "src/page.tsx";
  expect(
    lint("no-reach-in-selectors", {
      [file]:
        'import Button from "@/design-system/components/button"; const view=<Button className="[&_+_p]:mt-2 [&_~_p]:mt-2 [&_>_p]:mt-2"/>;',
    })[file],
  ).toStrictEqual([expect.stringContaining("[&_>_p]:mt-2")]);
});

test("leaves a local button that shadows the import", () => {
  const file = "src/page.tsx";
  expect(
    lint("no-reach-in-selectors", {
      [file]:
        'import Button from "@/design-system/components/button"; function Widget(Button){return <Button className="[&_svg]:size-4"/>;}',
    })[file],
  ).toStrictEqual([]);
});
