import { expect, test } from "vitest";

import { lint, lintBare } from "./rule.test-utils.ts";

test("reports an import between two surfaces", () => {
  const result = lint("no-cross-surface-imports", {
    "src/components/article/layout.tsx":
      'import { Checkout } from "@/components/billing/checkout";\n\nexport const Layout = Checkout;\n',
    "src/components/billing/checkout.tsx":
      'export const Checkout = "checkout";\n',
  });

  expect(result["src/components/article/layout.tsx"]).toHaveLength(1);

  expect(result["src/components/article/layout.tsx"]?.join("\n")).toContain(
    "article imports from billing",
  );

  expect(result["src/components/billing/checkout.tsx"]).toHaveLength(0);
});

test("accepts an import from a shared surface", () => {
  const result = lint(
    "no-cross-surface-imports",
    {
      "src/components/article/layout.tsx":
        'import { Checkout } from "@/components/billing/checkout";\n\nexport const Layout = Checkout;\n',
      "src/components/billing/checkout.tsx":
        'export const Checkout = "checkout";\n',
    },
    {
      shared: ["billing"],
    },
  );

  expect(result["src/components/article/layout.tsx"]).toHaveLength(0);
});

test("accepts an import from the primitives when they sit beside the surfaces", () => {
  const result = lint(
    "no-cross-surface-imports",
    {
      "src/components/billing/plan.tsx":
        'import { Button } from "@/components/ui/button";\nexport default function Fixture() {\n  return (\n    <Button />\n  );\n}\n',
    },
    { primitives: "src/components/ui" },
  );

  expect(result["src/components/billing/plan.tsx"]).toHaveLength(0);
});

test("accepts any import made by a composing surface", () => {
  const result = lint(
    "no-cross-surface-imports",
    {
      "src/components/billing/checkout.tsx":
        'import { Shell } from "@/components/shell/shell";\n\nexport const Checkout = Shell;\n',
      "src/components/shell/shell.tsx":
        'import { Checkout } from "@/components/billing/checkout";\n\nexport const Shell = Checkout;\n',
    },
    {
      composers: ["shell"],
    },
  );

  expect(result["src/components/shell/shell.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/checkout.tsx"]).toHaveLength(1);
});

test("accepts a primitives folder written with a trailing slash", () => {
  const result = lint(
    "no-cross-surface-imports",
    {
      "src/components/billing/invoice.tsx":
        'import { Button } from "@/components/ui/button";\n\nexport const Invoice = Button;\n',
      "src/components/ui/button.tsx": 'export const Button = "button";\n',
    },
    undefined,
    { primitives: "src/components/ui/" },
  );

  expect(result["src/components/billing/invoice.tsx"]).toHaveLength(0);
});

test("reads surfaces written as an aliased prefix", () => {
  const result = lint(
    "no-cross-surface-imports",
    {
      "src/features/article/layout.tsx":
        'import { Checkout } from "@/features/billing/checkout";\n\nexport const Layout = Checkout;\n',
    },
    { surfaces: ["@/features/"] },
  );

  expect(result["src/features/article/layout.tsx"]?.join("\n")).toContain(
    "article imports from billing",
  );
});

test("reads the default surfaces folder the alias gives", () => {
  const result = lintBare("no-cross-surface-imports", {
    files: {
      "app/components/article/layout.tsx":
        'import { Checkout } from "@/components/billing/checkout";\n\nexport const Layout = Checkout;\n',
      "app/components/billing/checkout.tsx":
        'export const Checkout = "checkout";\n',
    },
    folders: ["app/design-system/components"],
    settings: { alias: { "@/": "app/" } },
  });

  expect(result["app/components/article/layout.tsx"]?.join("\n")).toContain(
    "article imports from billing",
  );
});

test("reports only an import that can bring in a component", () => {
  const result = lint("no-cross-surface-imports", {
    "src/components/article/sidebar.tsx":
      'import "@/components/reader/reader.css";\nimport type { Plan } from "@/components/billing/plans";\nimport { type CopyEvent } from "@/components/code/copy-button";\nimport { useReader } from "@/components/reader/reader-context";\nimport { LEFT_SIDEBAR } from "@/components/layout/magazine-main";\nimport { inlineMarkdown } from "@/components/marketing/inline-markdown";\n\nexport type Props = { copy: CopyEvent; plan: Plan };\n\nexport const Sidebar = [useReader, LEFT_SIDEBAR, inlineMarkdown];\n',
    "src/components/article/layout.tsx":
      'import { lazy } from "react";\nimport PricingCards from "@/components/billing/pricing-cards";\nimport { CarouselControls, useCarousel } from "@/components/preview/carousel";\n\nexport { SeatCard } from "@/components/billing/seat-card";\nexport * from "@/components/billing/plans";\n\nexport const Checkout = lazy(() => import("@/components/billing/checkout"));\n\nexport const Layout = [PricingCards, CarouselControls, useCarousel];\n',
  });

  expect(result["src/components/article/sidebar.tsx"]).toHaveLength(0);

  expect(result["src/components/article/layout.tsx"]).toHaveLength(5);
});

test("accepts an import from any of several primitives folders", () => {
  const result = lint(
    "no-cross-surface-imports",
    {
      "src/components/billing/plan.tsx":
        'import { Button } from "@/components/ui/button";\nimport { CheckIcon } from "@/components/icons/check";\n\nexport const Plan = [Button, CheckIcon];\n',
    },
    undefined,
    { primitives: ["src/components/ui", "src/components/icons"] },
  );

  expect(result["src/components/billing/plan.tsx"]).toHaveLength(0);
});

test("accepts an import from a common or shared folder by default", () => {
  const result = lint("no-cross-surface-imports", {
    "src/components/sections/convert.tsx":
      'import ColorChip from "@/components/common/color-chip";\nimport { Logo } from "@/components/shared/logo";\n\nexport const Convert = [ColorChip, Logo];\n',
  });

  expect(result["src/components/sections/convert.tsx"]).toHaveLength(0);
});

test("leaves tests and stories", () => {
  const result = lint("no-cross-surface-imports", {
    "src/components/billing/checkout.test.tsx":
      'import { Hero } from "@/components/marketing/hero";\n\nexport const Fixture = Hero;\n',
    "src/components/billing/checkout.stories.tsx":
      'import { MarketingPage } from "@/components/layout/marketing-page";\n\nexport default { component: MarketingPage };\n',
  });

  expect(result["src/components/billing/checkout.test.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/checkout.stories.tsx"]).toHaveLength(0);
});

test("stays quiet when the primitives folder does not exist", () => {
  const plan =
    'import { Button } from "@/components/ui/button";\nimport { Checkout } from "@/components/checkout/checkout";\n\nexport const Plan = [Button, Checkout];\n';

  expect(
    lintBare("no-cross-surface-imports", {
      files: { "src/components/billing/plan.tsx": plan },
    })["src/components/billing/plan.tsx"]?.filter((message) =>
      message.includes("imports from"),
    ),
  ).toHaveLength(0);

  expect(
    lintBare("no-cross-surface-imports", {
      files: {
        "src/components/billing/plan.tsx": plan,
        "src/components/ui/button.tsx": 'export const Button = "button";\n',
      },
      settings: { primitives: "src/components/ui" },
    })["src/components/billing/plan.tsx"],
  ).toStrictEqual([
    "billing imports from checkout. A component two parts of the product use belongs to the design system. Move it to src/components/ui, or pass it in through props.",
  ]);
});

test("checks an actual surface index unless a sibling module takes precedence", () => {
  const file = "src/components/article/layout.tsx";
  expect(
    lint("no-cross-surface-imports", {
      [file]:
        'import { Billing } from "@/components/billing"; import { Card } from "@/components/card"; import { Missing } from "@/components/missing";',
      "src/components/billing/index.ts": "export const Billing = 1;",
      "src/components/card/index.ts": "export const Card = 1;",
      "src/components/card.ts": "export const Card = 2;",
    })[file],
  ).toStrictEqual([expect.stringContaining("article imports from billing")]);
});
