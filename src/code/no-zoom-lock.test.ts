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

  expect(result["src/app/head.tsx"]).toStrictEqual([
    "maximum-scale=1 and user-scalable=no stop people from zooming the page. Remove them. If they are there to stop iOS zooming into a focused input, give the input a 16px font size.",
  ]);
});

test("reads user-scalable=false and capitals, which browsers also take as no", () => {
  const result = lint(rule, {
    "src/app/head.tsx":
      'export default function Head() {\n  return (\n    <>\n      <meta name="viewport" content="width=device-width, user-scalable=false" />\n      <meta name="viewport" content="width=device-width, User-Scalable=NO" />\n      <meta name="viewport" content="width=device-width, maximum-scale=10, user-scalable=yes" />\n    </>\n  );\n}\n',
  });

  expect(result["src/app/head.tsx"]).toStrictEqual([
    "user-scalable=false stops people from zooming the page. Remove it. If it is there to stop iOS zooming into a focused input, give the input a 16px font size.",
    "User-Scalable=NO stops people from zooming the page. Remove it. If it is there to stop iOS zooming into a focused input, give the input a 16px font size.",
  ]);
});

test("leaves a viewport that zooms and objects that are not one", () => {
  const result = lint(rule, {
    "src/app/layout.tsx":
      'export const viewport = { initialScale: 1, maximumScale: 5, userScalable: true };\nexport const camera = { maximumScale: 1, userScalable: false };\n\nexport default function Head() {\n  return <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />;\n}\n',
  });

  expect(result["src/app/layout.tsx"]).toHaveLength(0);
});

test("writes the value as written and the zoom a scale under 2 still allows", () => {
  const result = lint(rule, {
    "src/app/layout.tsx":
      'export const viewport = { maximumScale: 1.0 };\n\nexport default function Head() {\n  return <meta name="viewport" content="width=device-width, maximum-scale=1.5" />;\n}\n',
  });

  expect(result["src/app/layout.tsx"]).toStrictEqual([
    "maximumScale: 1.0 stops people from zooming the page. Remove it. If it is there to stop iOS zooming into a focused input, give the input a 16px font size.",
    "maximum-scale=1.5 stops people from zooming the page past 150%. Remove it. If it is there to stop iOS zooming into a focused input, give the input a 16px font size.",
  ]);
});
