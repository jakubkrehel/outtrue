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

test("reads allowIn written from the repo root of a monorepo", () => {
  const result = lint(
    rule,
    {
      "apps/web/package.json": "{}",
      "apps/web/src/app/wrapper.tsx":
        'import { Esqia } from "esqia";\n\nexport default Esqia;\n',
    },
    { ...options, allowIn: ["apps/web/src/app/wrapper.tsx"] },
  );

  expect(result["apps/web/src/app/wrapper.tsx"]).toHaveLength(0);
});

test("leaves config files, tests and stories, which never ship", () => {
  const result = lint(
    rule,
    {
      "next.config.ts":
        'import { withEsqia } from "esqia/next";\n\nexport default withEsqia({});\n',
      "src/app/editor.test.tsx":
        'import { Esqia } from "esqia";\n\nexport const subject = Esqia;\n',
      "src/app/editor.stories.tsx":
        'import { Esqia } from "esqia";\n\nexport default { component: Esqia };\n',
    },
    options,
  );

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("checks a route folder named test, which ships like any other", () => {
  const result = lint(
    rule,
    {
      "src/app/test/page.tsx": page,
      "src/app/(marketing)/fixtures/page.tsx":
        'import { Esqia } from "esqia";\n\nexport default Esqia;\n',
    },
    { packages: ["esqia"], routes: ["src/app/test"] },
  );

  expect(result["src/app/test/page.tsx"]).toStrictEqual([
    'src/app/test/page.tsx is a dev-only route that production still serves. Call notFound() unless process.env.NODE_ENV is "development", here or in a layout above it.',
  ]);

  expect(result["src/app/(marketing)/fixtures/page.tsx"]).toStrictEqual([
    'esqia is a dev tool, and a static import ships it to production. Load it with import("esqia") behind process.env.NODE_ENV === "development".',
  ]);
});

test("accepts any read of the environment as the check", () => {
  const result = lint(
    rule,
    {
      "src/app/preview.tsx":
        'export const load =\n  process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" ? () => import("esqia") : null;\n',
      "src/app/vite.tsx":
        'export const load = import.meta.env.VITE_DEVTOOLS ? () => import("esqia") : null;\n',
      "src/app/typed.tsx":
        'import { env } from "@/env";\n\nexport const load = env.NEXT_PUBLIC_DEVTOOLS ? () => import("esqia") : null;\n',
      "src/app/destructured.tsx":
        'const { NODE_ENV } = process.env;\n\nexport const load = NODE_ENV === "development" ? () => import("esqia") : null;\n',
      "src/app/dev/preview/layout.tsx":
        'import { notFound } from "next/navigation";\n\nexport default function Layout({ children }: { children: string }) {\n  if (process.env.VERCEL_ENV === "production") {\n    notFound();\n  }\n  return children;\n}\n',
      "src/app/dev/preview/page.tsx": page,
      "src/app/dev/hosted/layout.tsx":
        'import { notFound } from "next/navigation";\n\nconst { VERCEL_ENV } = process.env;\n\nexport default function Layout({ children }: { children: string }) {\n  if (VERCEL_ENV === "production") {\n    notFound();\n  }\n  return children;\n}\n',
      "src/app/dev/hosted/page.tsx": page,
    },
    options,
  );

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("accepts a dev flag imported from another module as the check", () => {
  const result = lint(
    rule,
    {
      "src/app/tools.tsx":
        'import dynamic from "next/dynamic";\nimport { isDev } from "@/lib/env";\n\nconst Esqia = dynamic(() => import("esqia"));\n\nexport const Tools = () => (isDev ? <Esqia /> : null);\n',
      "src/app/device.tsx":
        'import { isDevice } from "@/lib/env";\n\nexport const load = isDevice ? () => import("esqia") : null;\n',
      "src/app/environment.tsx":
        'import { NODE_ENV } from "@/lib/env";\n\nexport const load = NODE_ENV === "development" ? () => import("esqia") : null;\n',
      "src/app/dev/flagged/layout.tsx":
        'import { notFound } from "next/navigation";\nimport { IS_PRODUCTION } from "@/lib/env";\n\nexport default function Layout({ children }: { children: string }) {\n  if (IS_PRODUCTION) {\n    notFound();\n  }\n  return children;\n}\n',
      "src/app/dev/flagged/page.tsx": page,
      "src/app/dev/product/layout.tsx":
        'import { isProductPage } from "@/lib/pages";\n\nexport default function Layout({ children }: { children: string }) {\n  return isProductPage ? children : null;\n}\n',
      "src/app/dev/product/page.tsx": page,
    },
    options,
  );

  expect(result).toStrictEqual({
    "src/app/device.tsx": [
      'import("esqia") loads a dev tool and nothing in this file checks the environment. Wrap it in process.env.NODE_ENV === "development".',
    ],
    "src/app/dev/flagged/layout.tsx": [],
    "src/app/dev/flagged/page.tsx": [],
    "src/app/dev/product/layout.tsx": [],
    "src/app/dev/product/page.tsx": [
      'src/app/dev/product/page.tsx is a dev-only route that production still serves. Call notFound() unless process.env.NODE_ENV is "development", here or in a layout above it.',
    ],
    "src/app/environment.tsx": [],
    "src/app/tools.tsx": [],
  });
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

test("allowIn exempts imports but still requires a route guard", () => {
  const path = "src/app/dev/page.tsx";
  const result = lint(
    rule,
    { [path]: 'import "esqia"; import("esqia/editor");\n' + page },
    { ...options, allowIn: [path] },
  );
  expect(result[path]).toStrictEqual([
    expect.stringContaining("dev-only route"),
  ]);
});
