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
