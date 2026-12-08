import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/lazy-motion-features";

const page = (body: string) =>
  `import { domAnimation, LazyMotion, m } from "motion/react";\n\nexport default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a prop that domAnimation does not load", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<LazyMotion features={domAnimation}><m.div layoutId="a" /><m.div drag="x" /></LazyMotion>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "layoutId on <m.div> needs domMax, and LazyMotion loads domAnimation here, so it does nothing. Load domMax, or remove layoutId.",
    "drag on <m.div> needs domMax, and LazyMotion loads domAnimation here, so it does nothing. Load domMax, or remove drag.",
  ]);
});

test("leaves props that domAnimation loads and other elements", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<m.div animate={{ opacity: 1 }} whileHover={{ scale: 1.02 }} />",
        "<motion.div layout />",
        "<m layout />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

const bare = (features: string) =>
  `import { ${features} } from "motion/react";\n\nexport default function Fixture() {\n  return <m.div layout />;\n}\n`;

test("leaves a file that loads domMax or nothing", () => {
  const result = lint(rule, {
    "src/app/a.tsx": bare("domAnimation, domMax, m"),
    "src/app/b.tsx": bare("m"),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("reads the features the app loads from the option", () => {
  const result = lint(
    rule,
    { "src/app/page.tsx": bare("m") },
    { features: "domAnimation" },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});
