import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/concentric-radius";

const page = (body: string) =>
  `export default function Fixture({ children }: { children: string }) {\n  return (\n    <section>\n      ${body}\n      {children}\n    </section>\n  );\n}\n`;

test("reports an inner radius that is not the outer one less the padding", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="rounded-2xl bg-gray-100 p-1"><button className="rounded-lg px-3">Save</button></div>\n      <div className="rounded-[20px] p-1.5"><img className="rounded-2xl" alt="" /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-lg on <button> is not concentric with rounded-2xl p-1 around it. The outer radius is 16px and the padding 4px, so the inner radius is 12px: rounded-xl.",
    "rounded-2xl on <img> is not concentric with rounded-[20px] p-1.5 around it. The outer radius is 20px and the padding 6px, so the inner radius is 14px: rounded-[14px].",
  ]);
});

test("accepts concentric radii, with or without the border counted", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="rounded-2xl p-1"><div className="rounded-xl" /></div>\n      <div className="rounded-2xl border p-1"><div className="rounded-xl" /></div>\n      <div className="rounded-2xl border p-1"><div className="rounded-[11px]" /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("stays quiet when it cannot tell the child sits in the corner", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="rounded-2xl p-1"><div className="rounded-lg" /><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1"><div className="size-8 rounded-lg" /></div>',
        '<div className="rounded-2xl p-1"><div className="mx-auto rounded-lg" /></div>',
        '<div className="flex items-center rounded-2xl p-1"><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl px-1 py-2"><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1 md:p-2"><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1"><div className="rounded-lg md:rounded-xl" /></div>',
        '<div className="rounded-full p-1"><div className="rounded-full" /></div>',
        '<div className="rounded-lg p-4"><div className="rounded-md" /></div>',
        '<div className="rounded-3xl p-3"><div className="rounded-md" /></div>',
        '<div className="rounded-2xl p-1"><div className={children} /></div>',
        '<div className="rounded-2xl p-1">{children}<div className="rounded-lg" /></div>',
        '<div className="rounded-card p-1"><div className="rounded-lg" /></div>',
        '<div className={cn("rounded-2xl", { "p-1": false })}><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1"><div className={cn(children && "rounded-lg")} /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the radius scale from the theme and skips a step it cannot resolve", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      "@theme {\n  --radius-lg: 0.625rem;\n  --radius-xl: calc(var(--radius) + 4px);\n  --radius-card: 20px;\n}\n",
    "src/app/page.tsx": page(
      '<div className="rounded-card p-1"><div className="rounded-lg" /></div>\n      <div className="rounded-xl p-1"><div className="rounded-lg" /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-lg on <div> is not concentric with rounded-card p-1 around it. The outer radius is 20px and the padding 4px, so the inner radius is 16px: rounded-2xl.",
  ]);
});

test("reads a theme radius written in steps of the spacing scale", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      "@theme {\n  --radius-md: --spacing(1.5);\n  --radius-lg: calc(var(--spacing) * 2);\n  --radius-xl: --spacing(2.5);\n}\n",
    "src/app/page.tsx": page(
      '<div className="rounded-xl p-1"><div className="rounded-xl" /></div>\n      <div className="rounded-xl p-1"><div className="rounded-md" /></div>\n      <div className="rounded-lg p-0.5"><div className="rounded-lg" /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-xl on <div> is not concentric with rounded-xl p-1 around it. The outer radius is 10px and the padding 4px, so the inner radius is 6px: rounded-md.",
    "rounded-lg on <div> is not concentric with rounded-lg p-0.5 around it. The outer radius is 8px and the padding 2px, so the inner radius is 6px: rounded-md.",
  ]);
});

test("counts those steps in the theme's own spacing", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      "@theme {\n  --spacing: 0.5rem;\n  --radius-lg: --spacing(1);\n  --radius-xl: --spacing(2);\n}\n",
    "src/app/page.tsx": page(
      '<div className="rounded-xl p-1"><div className="rounded-xl" /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-xl on <div> is not concentric with rounded-xl p-1 around it. The outer radius is 16px and the padding 8px, so the inner radius is 8px: rounded-lg.",
  ]);
});

test("reads a theme radius written from --radius", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      ":root {\n  --radius: 0.625rem;\n}\n@theme inline {\n  --radius-md: calc(var(--radius) - 2px);\n  --radius-lg: var(--radius);\n  --radius-xl: calc(var(--radius) + 4px);\n  --radius-2xl: calc(var(--radius) * 1.8);\n}\n",
    "src/app/page.tsx": page(
      [
        '<div className="rounded-xl p-1"><div className="rounded-lg" /></div>',
        '<div className="rounded-xl p-1"><div className="rounded-md" /></div>',
        '<div className="rounded-2xl p-1"><div className="rounded-lg" /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-md on <div> is not concentric with rounded-xl p-1 around it. The outer radius is 14px and the padding 4px, so the inner radius is 10px: rounded-lg.",
    "rounded-lg on <div> is not concentric with rounded-2xl p-1 around it. The outer radius is 18px and the padding 4px, so the inner radius is 14px: rounded-xl.",
  ]);
});

test("skips a --radius the theme sets to more than one value", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      ":root {\n  --radius: 0.625rem;\n}\n.compact {\n  --radius: 0.25rem;\n}\n@theme inline {\n  --radius-md: calc(var(--radius) - 2px);\n  --radius-xl: calc(var(--radius) + 4px);\n}\n",
    "src/app/page.tsx": page(
      '<div className="rounded-xl p-1"><div className="rounded-md" /></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads only arbitrary radii in a Tailwind 3 project, whose scale lives in its config", () => {
  const body = [
    '<div className="rounded-md p-1"><div className="rounded-sm" /></div>',
    '<div className="rounded-[10px] p-1"><div className="rounded-[8px]" /></div>',
  ].join("\n      ");
  const arbitrary = [
    "rounded-[8px] on <div> is not concentric with rounded-[10px] p-1 around it. The outer radius is 10px and the padding 4px, so the inner radius is 6px: rounded-[6px].",
  ];

  expect(
    lint(rule, {
      "src/app/page.tsx": page(body),
      "tailwind.config.js": "module.exports = { content: [] };\n",
    })["src/app/page.tsx"],
  ).toStrictEqual(arbitrary);
  expect(
    lint(rule, {
      "src/app/globals.css": "@tailwind base;\n@tailwind utilities;\n",
      "src/app/page.tsx": page(body),
    })["src/app/page.tsx"],
  ).toStrictEqual(arbitrary);
  expect(
    lint(rule, {
      "package.json": JSON.stringify({
        devDependencies: { tailwindcss: "^3.4.1" },
      }),
      "src/app/page.tsx": page(body),
    })["src/app/page.tsx"],
  ).toStrictEqual(arbitrary);
});

test("reads bare rounded from a --radius set in @theme", () => {
  const result = lint(rule, {
    "src/app/globals.css": "@theme {\n  --radius: 0.75rem;\n}\n",
    "src/app/page.tsx": page(
      [
        '<div className="rounded-2xl p-1"><div className="rounded" /></div>',
        '<div className="rounded p-1"><div className="rounded-sm" /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-sm on <div> is not concentric with rounded p-1 around it. The outer radius is 12px and the padding 4px, so the inner radius is 8px: rounded-lg.",
  ]);
});

test("compares theme radii without rounding errors", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      ":root {\n  --radius: 0.7rem;\n}\n@theme inline {\n  --radius-lg: calc(var(--radius) + 1.6px);\n  --radius-xl: calc(var(--radius) * 1.5);\n}\n",
    "src/app/page.tsx": page(
      [
        '<div className="rounded-xl p-1"><div className="rounded-lg" /></div>',
        '<div className="rounded-xl p-1"><div className="rounded-md" /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-md on <div> is not concentric with rounded-xl p-1 around it. The outer radius is 16.8px and the padding 4px, so the inner radius is 12.8px: rounded-lg.",
  ]);
});

test("reads a namespaced or member element without failing", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<svg:g className="rounded-2xl p-1"><rect className="rounded-lg" /></svg:g>',
        '<Card.Root className="rounded-2xl p-1"><Card.Body className="rounded-lg" /></Card.Root>',
        '<div hidden className="rounded-2xl p-1"><div className="rounded-xl" /></div>',
      ].join("\n      "),
    ),
    "src/app/empty.tsx": "",
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "rounded-lg on <rect> is not concentric with rounded-2xl p-1 around it. The outer radius is 16px and the padding 4px, so the inner radius is 12px: rounded-xl.",
    "rounded-lg on <Card.Body> is not concentric with rounded-2xl p-1 around it. The outer radius is 16px and the padding 4px, so the inner radius is 12px: rounded-xl.",
  ]);
  expect(result["src/app/empty.tsx"] ?? []).toHaveLength(0);
});

test("lets a stylesheet override the radii it imports", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\n@import "./tokens.css";\n\n@theme {\n  --radius-card: 1rem;\n}\n',
    "src/app/tokens.css": "@theme {\n  --radius-card: 0.5rem;\n}\n",
    "src/app/page.tsx": page(
      '<div className="rounded-card p-1"><div className="rounded-[12px]">x</div></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

test("leaves a radius or spacing step that a class redefines", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\n@import "./themes.css";\n\n@theme {\n  --radius-lg: 1rem;\n}\n\n.dense {\n  --radius-lg: 0.5rem;\n}\n',
    "src/app/themes.css": ".theme-dense {\n  --spacing: 0.2rem;\n}\n",
    "src/app/page.tsx": page(
      '<div className="rounded-lg p-1"><div className="rounded-xl">x</div></div>\n      <div className="rounded-3xl p-2"><div className="rounded-2xl">x</div></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

test("leaves an inset changed by an inline style or a nonuniform border", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="rounded-2xl p-1" style={{padding: 8}}><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1"><div className="rounded-lg" style={{borderRadius: 12}} /></div>',
        '<div className="rounded-2xl p-1 border-t-4"><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1 border-[4px]"><div className="rounded-lg" /></div>',
        '<div className="rounded-2xl p-1 md:border-4"><div className="rounded-lg" /></div>',
      ].join("\n"),
    ),
  });
  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

test("does not suggest a radius removed by a theme reset", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      "@theme { --radius-*: initial; --radius-card: 16px; }",
    "src/app/page.tsx": page(
      '<div className="rounded-card p-1"><div className="rounded-[8px]" /></div>',
    ),
  });
  expect(result["src/app/page.tsx"]?.[0]).toContain("rounded-[12px]");
});
