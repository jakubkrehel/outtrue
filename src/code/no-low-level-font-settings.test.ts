import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-low-level-font-settings";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a setting that has its own property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p className=\"[font-feature-settings:'tnum']\" />",
        "<p className=\"[font-variation-settings:'wght'_650]\" />",
        '<p style={{ fontFeatureSettings: \'"zero", "ss01"\' }} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"tnum" is font-variant-numeric: tabular-nums. Write tabular-nums, which a later font setting does not overwrite.',
    '"wght" is font-weight. Write a weight class such as font-semibold or font-[650], which a later font setting does not overwrite.',
    '"zero" is font-variant-numeric: slashed-zero. Write slashed-zero, which a later font setting does not overwrite.',
  ]);
});

test("leaves features with no property of their own", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p className=\"[font-feature-settings:'ss01'] tabular-nums\" />",
        "<p className=\"[font-variation-settings:'opsz'_32]\" />",
        "<p className=\"[font-feature-settings:'tnum'_0]\" />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
