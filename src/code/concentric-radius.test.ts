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
