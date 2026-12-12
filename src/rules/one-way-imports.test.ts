import { expect, test } from "vitest";

import { lint, lintBare } from "./rule.test-utils.ts";

test("reports an import from a higher level", () => {
  const result = lint("one-way-imports", {
    "src/design-system/components/card.tsx":
      'import { Pricing } from "@/components/pricing";\n\nexport const Card = Pricing;\n',
    "src/components/pricing.tsx":
      'import { Card } from "@/design-system/components/card";\n\nexport const Pricing = Card;\n',
  });

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(1);

  expect(result["src/design-system/components/card.tsx"]?.join("\n")).toContain(
    "src/design-system sits below src/components",
  );

  expect(result["src/components/pricing.tsx"]).toHaveLength(0);
});

test("accepts imports that point down and ones from packages", () => {
  const result = lint("one-way-imports", {
    "src/app/page.tsx":
      'import Link from "next/link";\nimport { Card } from "@/components/card";\nimport { Button } from "@/design-system/components/button";\nimport { helper } from "./helper";\n\nexport default function Fixture() {\n  return <Card><Button /><Link href="/" />{helper}</Card>;\n}\n',
    "src/components/card.tsx":
      'import { Button } from "../design-system/components/button";\n\nexport function Card() {\n  return <Button />;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);

  expect(result["src/components/card.tsx"]).toHaveLength(0);
});

test("puts the shared primitives folder below the components around it", () => {
  const result = lint(
    "one-way-imports",
    {
      "src/components/ui/button.tsx":
        'import { Invoice } from "@/components/billing/invoice";\n\nexport const Button = Invoice;\n',
      "src/components/billing/invoice.tsx":
        'import { Button } from "@/components/ui/button";\n\nexport const Invoice = Button;\n',
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/components/ui/button.tsx"]?.join("\n")).toContain(
    "src/components/ui sits below src/components",
  );

  expect(result["src/components/billing/invoice.tsx"]).toHaveLength(0);
});

test("keeps several primitives folders on one level", () => {
  const result = lint(
    "one-way-imports",
    {
      "src/base/token.tsx": 'export const token = "token";\n',
      "src/ui/button.tsx":
        'import { token } from "@/base/token";\n\nexport const Button = token;\n',
    },
    undefined,
    { primitives: ["src/ui", "src/base"] },
  );

  expect(result["src/ui/button.tsx"]).toHaveLength(0);
});

test("reads layers written as aliased prefixes", () => {
  const result = lint(
    "one-way-imports",
    {
      "src/features/pricing.tsx": 'export const Pricing = "pricing";\n',
      "src/ui/card.tsx":
        'import { Pricing } from "@/features/pricing";\n\nexport const Card = Pricing;\n',
    },
    { layers: ["@/ui/", "@/features/"] },
  );

  expect(result["src/ui/card.tsx"]?.join("\n")).toContain(
    "src/ui sits below src/features",
  );
});

test("reads the default layers from the folder the alias gives", () => {
  const result = lintBare("one-way-imports", {
    files: {
      "app/components/pricing.tsx": 'export const Pricing = "pricing";\n',
      "app/design-system/components/card.tsx":
        'import { Pricing } from "@/components/pricing";\n\nexport const Card = Pricing;\n',
    },
    settings: { alias: { "@/": "app/" } },
  });

  expect(result["app/design-system/components/card.tsx"]?.join("\n")).toContain(
    "app/design-system sits below app/components",
  );
});

test("leaves tests and stories", () => {
  const result = lint("one-way-imports", {
    "src/app/providers.tsx":
      "export function Providers() {\n  return null;\n}\n",
    "src/components/billing/checkout.tsx":
      'export const Checkout = "checkout";\n',
    "src/design-system/components/button.stories.tsx":
      'import { Providers } from "@/app/providers";\n\nexport default { decorators: [Providers] };\n',
    "src/design-system/components/button.test.tsx":
      'import { Checkout } from "@/components/billing/checkout";\n\nexport const Fixture = Checkout;\n',
  });

  expect(
    result["src/design-system/components/button.stories.tsx"],
  ).toHaveLength(0);

  expect(result["src/design-system/components/button.test.tsx"]).toHaveLength(
    0,
  );
});

test("stays quiet when the alias points at a folder that does not exist", () => {
  const result = lintBare("one-way-imports", {
    files: {
      "components/ui/button.tsx": 'export const Button = "button";\n',
      "components/ui/sidebar.tsx":
        'import { Button } from "@/components/ui/button";\n\nexport const Sidebar = Button;\n',
    },
    settings: { primitives: "components/ui" },
  });

  expect(result["components/ui/sidebar.tsx"]?.join("\n")).not.toContain(
    "sits below",
  );
});

test("names the module to move when the import brings no component", () => {
  const result = lint("one-way-imports", {
    "src/app/actions/waitlist.ts":
      '"use server";\n\nexport async function addToWaitlist() {}\n',
    "src/app/cards/card.tsx":
      "export default function Card() {\n  return null;\n}\n",
    "src/components/hero/waitlist.tsx":
      'import { addToWaitlist } from "@/app/actions/waitlist";\nimport Card from "@/app/cards/card";\n\nexport const parts = [addToWaitlist, Card];\n',
  });

  expect(result["src/components/hero/waitlist.tsx"]).toStrictEqual([
    "src/components sits below src/app and can't import from it. Move @/app/actions/waitlist out of src/app, or pass what this needs through props.",
    "src/components sits below src/app and can't import from it. Pass what this needs through props, or move the file up to src/app.",
  ]);
});
