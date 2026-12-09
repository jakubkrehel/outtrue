import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-zoom-lock";

test("reports a viewport that stops zooming", () => {
  const result = lint(rule, {
    "src/app/layout.tsx":
      'export const viewport = { maximumScale: 1, width: "device-width" };\n',
    "src/app/login/page.tsx":
      "export function generateViewport() {\n  return { userScalable: false };\n}\n",
    "src/app/head.tsx":
      'export default function Head() {\n  return <meta name="viewport" content="width=device-width, maximum-scale=1, user-scalable=no" />;\n}\n',
  });

  expect(result["src/app/layout.tsx"]).toStrictEqual([
    "maximumScale: 1 stops people from zooming the page. Remove it. If it is there to stop iOS zooming into a focused input, give the input a 16px font size.",
  ]);

  expect(result["src/app/login/page.tsx"]).toHaveLength(1);

  expect(result["src/app/head.tsx"]?.join("\n")).toContain(
    "maximum-scale=1 stops people from zooming the page.",
  );
});

test("leaves a viewport that zooms and objects that are not one", () => {
  const result = lint(rule, {
    "src/app/layout.tsx":
      'export const viewport = { initialScale: 1, maximumScale: 5, userScalable: true };\nexport const camera = { maximumScale: 1, userScalable: false };\n\nexport default function Head() {\n  return <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />;\n}\n',
  });

  expect(result["src/app/layout.tsx"]).toHaveLength(0);
});
