import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-layout-id-enter-exit";

const page = (body: string) =>
  `import { m } from "motion/react";\n\nexport default function Fixture() {\n  return ${body};\n}\n`;

test("reports initial and exit on a shared element", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<m.div layoutId="tab" initial={{ opacity: 0 }} exit={{ opacity: 0 }} />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> has layoutId and initial. A shared element animates from the one it replaces, and initial runs over that animation. Remove initial.",
    "<m.div> has layoutId and exit. A shared element animates from the one it replaces, and exit runs over that animation. Remove exit.",
  ]);
});

test("leaves initial={false}, animate and elements without layoutId", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<m.div layoutId="tab" initial={false} animate={{ opacity: 1 }}><m.span initial={{ opacity: 0 }} exit={{ opacity: 0 }} /></m.div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
