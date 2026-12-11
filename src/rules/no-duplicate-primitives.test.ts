import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

const PRIMITIVE = "export default function Fixture() {\n  return <div />;\n}\n";

test("reports a component named like a primitive", () => {
  const result = lint("no-duplicate-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/design-system/components/input-otp.tsx": PRIMITIVE,
    "src/components/billing/button.tsx": PRIMITIVE,
    "src/components/billing/InputOTP.tsx": PRIMITIVE,
  });

  expect(result["src/components/billing/button.tsx"]?.join("\n")).toContain(
    "has the same name as the primitive in src/design-system/components/button.tsx",
  );

  expect(result["src/components/billing/InputOTP.tsx"]).toHaveLength(1);

  expect(result["src/design-system/components/button.tsx"]).toHaveLength(0);
});

test("accepts other names, tests and files that are not components", () => {
  const result = lint("no-duplicate-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/design-system/components/index.tsx": PRIMITIVE,
    "src/components/billing/checkout-button.tsx": PRIMITIVE,
    "src/components/billing/button.test.tsx": PRIMITIVE,
    "src/components/billing/index.tsx": PRIMITIVE,
    "src/lib/button.ts": "export const button = 1;\n",
  });

  expect(result["src/components/billing/checkout-button.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/button.test.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/index.tsx"]).toHaveLength(0);

  expect(result["src/lib/button.ts"]).toHaveLength(0);
});

test("reads the allow option", () => {
  const result = lint(
    "no-duplicate-primitives",
    {
      "src/design-system/components/button.tsx": PRIMITIVE,
      "src/components/billing/button.tsx": PRIMITIVE,
    },
    { allow: ["button"] },
  );

  expect(result["src/components/billing/button.tsx"]).toHaveLength(0);
});

test("leaves a file the framework names", () => {
  const result = lint("no-duplicate-primitives", {
    "src/design-system/components/icon.tsx": PRIMITIVE,
    "src/design-system/components/loading.tsx": PRIMITIVE,
    "src/app/icon.tsx": PRIMITIVE,
    "src/app/(shop)/cart/loading.tsx": PRIMITIVE,
    "src/components/billing/icon.tsx": PRIMITIVE,
  });

  expect(result["src/app/icon.tsx"]).toHaveLength(0);

  expect(result["src/app/(shop)/cart/loading.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/icon.tsx"]).toHaveLength(1);
});

test("counts a module in the primitives folder only when it exports a component", () => {
  const result = lint("no-duplicate-primitives", {
    "src/design-system/components/charts/utils.ts":
      "export const getFactors = (number: number) => [number];\nexport { type Factors } from './types';\n",
    "src/design-system/components/dialog.ts":
      'export { Dialog } from "@base-ui/react/dialog";\n',
    "src/components/qr/utils.tsx": PRIMITIVE,
    "src/components/billing/dialog.tsx": PRIMITIVE,
  });

  expect(result["src/components/qr/utils.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/dialog.tsx"]).toHaveLength(1);
});

test("matches an icon only with an icon", () => {
  const result = lint("no-duplicate-primitives", {
    "src/design-system/components/icons/gear.tsx": PRIMITIVE,
    "src/design-system/components/icons/qrcode.tsx": PRIMITIVE,
    "src/design-system/components/table.tsx": PRIMITIVE,
    "src/components/shared/qr-code.tsx": PRIMITIVE,
    "src/components/shared/icons/table.tsx": PRIMITIVE,
    "src/components/sidebar/icons/gear.tsx": PRIMITIVE,
  });

  expect(result["src/components/shared/qr-code.tsx"]).toHaveLength(0);

  expect(result["src/components/shared/icons/table.tsx"]).toHaveLength(0);

  expect(result["src/components/sidebar/icons/gear.tsx"]).toHaveLength(1);
});

test("leaves a file that sits in a route beside its page or layout", () => {
  const result = lint("no-duplicate-primitives", {
    "src/design-system/components/card.tsx": PRIMITIVE,
    "src/design-system/components/form.tsx": PRIMITIVE,
    "src/design-system/components/sidebar.tsx": PRIMITIVE,
    "src/app/layout.tsx": PRIMITIVE,
    "src/app/password/[linkId]/page.tsx": PRIMITIVE,
    "src/app/password/[linkId]/form.tsx": PRIMITIVE,
    "src/app/(dashboard)/layout.tsx": PRIMITIVE,
    "src/app/(dashboard)/sidebar.tsx": PRIMITIVE,
    "src/app/blog/page.mdx": "# Blog\n",
    "src/app/blog/_components/card.tsx": PRIMITIVE,
    "src/app/ui/billing/form.tsx": PRIMITIVE,
    "app/routes/card.tsx": PRIMITIVE,
  });

  expect(result["src/app/password/[linkId]/form.tsx"]).toHaveLength(0);

  expect(result["src/app/(dashboard)/sidebar.tsx"]).toHaveLength(0);

  expect(result["src/app/blog/_components/card.tsx"]).toHaveLength(0);

  expect(result["src/app/ui/billing/form.tsx"]).toHaveLength(1);

  expect(result["app/routes/card.tsx"]).toHaveLength(1);
});
