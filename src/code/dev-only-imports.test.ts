import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/dev-only-imports";

const options = { packages: ["esqia"], routes: ["src/app/dev"] };

const page = "export default function Page() {\n  return <main />;\n}\n";

test("reports a static import and an unguarded dynamic one", () => {
  const result = lint(
    rule,
    {
      "src/app/layout.tsx":
        'import { Esqia } from "esqia";\n\nexport default function Layout() {\n  return <Esqia />;\n}\n',
      "src/app/editor.tsx":
        'export const load = () => import("esqia/editor");\n',
    },
    options,
  );

  expect(result["src/app/layout.tsx"]).toStrictEqual([
    'esqia is a dev tool, and a static import ships it to production. Load it with import("esqia") behind process.env.NODE_ENV === "development".',
  ]);

  expect(result["src/app/editor.tsx"]).toStrictEqual([
    'import("esqia/editor") loads a dev tool and nothing in this file checks the environment. Wrap it in process.env.NODE_ENV === "development".',
  ]);
});

test("leaves a guarded dynamic import, type imports, allowed files and other packages", () => {
  const result = lint(
    rule,
    {
      "src/app/dev-editor.tsx":
        'import type { EsqiaProps } from "esqia";\nimport { lazy } from "react";\n\nexport const Editor =\n  process.env.NODE_ENV === "development"\n    ? lazy(() => import("esqia").then((mod) => ({ default: mod.Esqia })))\n    : null;\n\nexport type Props = EsqiaProps;\n',
      "src/app/wrapper.tsx":
        'import { Esqia } from "esqia";\n\nexport default Esqia;\n',
      "src/app/other.tsx":
        'import { tool } from "esqia-theme";\n\nexport default tool;\n',
    },
    { ...options, allowIn: ["src/app/wrapper.tsx"] },
  );

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("reports a dev route with no guard here or in a layout above", () => {
  const result = lint(
    rule,
    {
      "src/app/dev/open/page.tsx": page,
      "src/app/dev/states/layout.tsx":
        'import { notFound } from "next/navigation";\n\nexport default function Layout({ children }: { children: string }) {\n  if (process.env.NODE_ENV !== "development") {\n    notFound();\n  }\n  return children;\n}\n',
      "src/app/dev/states/final/page.tsx": page,
      "src/app/dev/reset/route.ts":
        'export function GET() {\n  return process.env.NODE_ENV === "development" ? new Response("ok") : new Response(null, { status: 404 });\n}\n',
      "src/app/dev/states/picker.tsx": page,
      "src/app/page.tsx": page,
    },
    options,
  );

  expect(result["src/app/dev/open/page.tsx"]).toStrictEqual([
    'src/app/dev/open/page.tsx is a dev-only route that production still serves. Call notFound() unless process.env.NODE_ENV is "development", here or in a layout above it.',
  ]);

  expect(
    Object.entries(result)
      .filter(([file]) => file !== "src/app/dev/open/page.tsx")
      .flatMap(([, messages]) => messages),
  ).toHaveLength(0);
});
