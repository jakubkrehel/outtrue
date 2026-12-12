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
    '"zero" is font-variant-numeric: slashed-zero. Write fontVariantNumeric: "slashed-zero", which a later font setting does not overwrite.',
  ]);
});

test("names the fix with the class's variant or as a style property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p className=\"md:[font-feature-settings:'tnum']\" />",
        "<motion.p animate={{ fontVariationSettings: \"'wght' 700\" }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"tnum" is font-variant-numeric: tabular-nums. Write md:tabular-nums, which a later font setting does not overwrite.',
    '"wght" is font-weight. Write fontWeight, such as fontWeight: 650, which a later font setting does not overwrite.',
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

test("keeps the important modifier and names a class Tailwind 3 has", () => {
  const result = lint(rule, {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^3.4.4" },
    }),
    "src/app/page.tsx": page(
      [
        "<p className=\"md:![font-feature-settings:'tnum']\" />",
        "<p className=\"[font-variation-settings:'wdth'_110]\" />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"tnum" is font-variant-numeric: tabular-nums. Write md:!tabular-nums, which a later font setting does not overwrite.',
    '"wdth" is font-stretch. Write a font-stretch class such as [font-stretch:110%], which a later font setting does not overwrite.',
  ]);
});

test("leaves the settings of a font family in a Tailwind 3 config, which takes no other property", () => {
  const result = lint(rule, {
    "tailwind.config.ts":
      'export default {\n  theme: {\n    extend: {\n      fontFamily: {\n        sans: ["Inter", { fontFeatureSettings: \'"cv11", "tnum"\' }],\n      },\n    },\n  },\n};\n',
  });

  expect(result["tailwind.config.ts"]).toHaveLength(0);
});

test("leaves test files, stories and fixtures, which do not ship", () => {
  const body = page("<p className=\"[font-feature-settings:'tnum']\" />");
  const result = lint(rule, {
    "src/components/price.stories.tsx": body,
    "src/components/price.test.tsx": body,
    "test/fixtures/app/page.tsx": body,
  });

  expect(result["src/components/price.stories.tsx"]).toHaveLength(0);
  expect(result["src/components/price.test.tsx"]).toHaveLength(0);
  expect(result["test/fixtures/app/page.tsx"]).toHaveLength(0);
});
