import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/spring-tokens";

const spring =
  'export const SPRING = { type: "spring", duration: 0.3, bounce: 0 };\n';

test("reports an inline spring outside the tokens module", () => {
  const result = lint(
    rule,
    { "src/app/page.tsx": spring, "src/lib/motion.ts": spring },
    { tokens: "@/lib/motion" },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'type: "spring" written inline drifts from the project\'s motion. Import a spring from @/lib/motion, or add one there.',
  ]);

  expect(result["src/lib/motion.ts"]).toHaveLength(0);
});

test("leaves other transitions, and everything when tokens is not set", () => {
  expect(
    lint(
      rule,
      {
        "src/app/page.tsx":
          'export const EASE = { type: "tween", duration: 0.2 };\nexport const kind = { type: "button" };\n',
      },
      { tokens: "src/lib/motion" },
    )["src/app/page.tsx"],
  ).toHaveLength(0);

  expect(
    lint(rule, { "src/app/page.tsx": spring })["src/app/page.tsx"],
  ).toHaveLength(0);
});
