import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/font-preload-crossorigin";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a font preload with no crossOrigin", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<link rel="preload" as="font" href="/a.woff2" type="font/woff2" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'A font preload with no crossOrigin is downloaded twice, since the browser always requests fonts in CORS mode. Add crossOrigin="anonymous".',
  ]);
});

test("leaves a preload with crossOrigin and other links", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<link rel="preload" as="font" href="/a.woff2" crossOrigin="anonymous" />',
        '<link rel="preload" as="font" href="/b.woff2" crossorigin="anonymous" />',
        '<link rel="preload" as="font" href="/c.woff2" crossorigin />',
        '<link rel="preload" as="image" href="/a.png" />',
        '<link rel="stylesheet" href="/a.css" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves test files, stories and fixtures, which do not ship", () => {
  const body = page('<link rel="preload" as="font" href="/a.woff2" />');
  const result = lint(rule, {
    "src/app/head.stories.tsx": body,
    "src/app/head.test.tsx": body,
    "test/fixtures/app/page.tsx": body,
  });

  expect(result["src/app/head.stories.tsx"]).toHaveLength(0);
  expect(result["src/app/head.test.tsx"]).toHaveLength(0);
  expect(result["test/fixtures/app/page.tsx"]).toHaveLength(0);
});
