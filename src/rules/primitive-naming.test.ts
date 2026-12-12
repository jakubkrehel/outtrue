import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a primitive named after a page or a variant", () => {
  const result = lint("primitive-naming", {
    "src/design-system/components/pricing-card-pro.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
    "src/design-system/components/card.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
  });

  expect(
    result["src/design-system/components/pricing-card-pro.tsx"],
  ).toHaveLength(1);

  expect(
    result["src/design-system/components/pricing-card-pro.tsx"]?.join("\n"),
  ).toContain("named after a page or a variant: pricing, pro");

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(0);
});

test("accepts names that only sound like a page or a tier", () => {
  const result = lint("primitive-naming", {
    "src/design-system/components/settings-menu.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
    "src/design-system/components/new-badge.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
  });

  expect(result["src/design-system/components/settings-menu.tsx"]).toHaveLength(
    0,
  );

  expect(result["src/design-system/components/new-badge.tsx"]).toHaveLength(0);
});

test("leaves the glyph an icon is named for, tests and stories", () => {
  const component =
    "export default function Fixture() {\n  return <svg />;\n}\n";
  const result = lint("primitive-naming", {
    "src/design-system/components/icons/home.tsx": component,
    "src/design-system/components/icons/lock-small.tsx": component,
    "src/design-system/components/icons/static-logo-old.tsx": component,
    "src/design-system/components/checkout-flow.test.tsx": component,
    "src/design-system/components/dashboard.stories.tsx": component,
  });

  expect(
    result["src/design-system/components/icons/static-logo-old.tsx"],
  ).toStrictEqual([
    "static-logo-old is named after a page or a variant: old. Name the primitive for what it is, static-logo, and move the variant into a prop.",
  ]);

  expect(result["src/design-system/components/icons/home.tsx"]).toHaveLength(0);

  expect(
    result["src/design-system/components/icons/lock-small.tsx"],
  ).toHaveLength(0);

  expect(
    result["src/design-system/components/checkout-flow.test.tsx"],
  ).toHaveLength(0);

  expect(
    result["src/design-system/components/dashboard.stories.tsx"],
  ).toHaveLength(0);
});

test("names the fix in the casing of the file", () => {
  const result = lint("primitive-naming", {
    "src/design-system/components/PricingCardPro.tsx":
      "export default function Fixture() {\n  return <div />;\n}\n",
  });

  expect(
    result["src/design-system/components/PricingCardPro.tsx"],
  ).toStrictEqual([
    "PricingCardPro is named after a page or a variant: Pricing, Pro. Name the primitive for what it is, Card, and move the variant into a prop.",
  ]);
});

test("leaves hooks and modules that export no component", () => {
  const result = lint("primitive-naming", {
    "src/design-system/components/use-small-screen.ts":
      "export const useSmallScreen = () => true;\n",
    "src/design-system/components/use-large-viewport.tsx":
      "export function useLargeViewport() {\n  return true;\n}\n",
    "src/design-system/components/pricing-utils.ts":
      "export const formatPrice = (value: number) => value;\n",
    "src/design-system/components/pricing-dialog.ts":
      'export { Dialog as PricingDialog } from "@base-ui/react/dialog";\n',
  });

  expect(
    result["src/design-system/components/use-small-screen.ts"],
  ).toHaveLength(0);

  expect(
    result["src/design-system/components/use-large-viewport.tsx"],
  ).toHaveLength(0);

  expect(result["src/design-system/components/pricing-utils.ts"]).toHaveLength(
    0,
  );

  expect(
    result["src/design-system/components/pricing-dialog.ts"],
  ).toStrictEqual([
    "pricing-dialog is named after a page or a variant: pricing. Name the primitive for what it is, dialog, and move the variant into a prop.",
  ]);
});
