import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/input-16px-on-mobile";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

test("reports a field whose text is under 16px on small screens", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="h-9 text-sm" type="email" />',
        '<textarea className="text-xs" />',
        '<select className="text-[13px]"><option>One</option></select>',
        '<input className="text-[0.875rem]" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "text-sm makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-sm, which keeps 16px on small screens.",
    "text-xs makes this <textarea> 12px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-xs, which keeps 16px on small screens.",
    "text-[13px] makes this <select> 13px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-[13px], which keeps 16px on small screens.",
    "text-[0.875rem] makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-[0.875rem], which keeps 16px on small screens.",
  ]);
});

test("leaves a field that is 16px on small screens or that it cannot read", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="text-base sm:text-sm" />',
        '<input className="text-base" />',
        '<input className="h-9" />',
        '<input className="text-sm max-sm:text-base" />',
        '<input className="text-sm pointer-coarse:text-base" />',
        '<input className="text-body-sm" />',
        '<input className="text-sm text-gray-500 md:text-sm" type="checkbox" />',
        '<input className="text-sm" type="range" />',
        '<input className={cn("text-sm", props.className)} />',
        '<input className="text-sm" {...props} />',
        '<Input className="text-sm" />',
        '<p className="text-sm">Text</p>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reads a size with a line height", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="text-sm/6" type="email" />',
        '<textarea className="text-xs/[18px]" />',
        '<input className="text-base/6 sm:text-sm/6" type="email" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "text-sm/6 makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base/6 sm:text-sm/6, which keeps 16px on small screens.",
    "text-xs/[18px] makes this <textarea> 12px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base/[18px] sm:text-xs/[18px], which keeps 16px on small screens.",
  ]);
});

test("leaves a field that never takes focus for typing or sets its size in style", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="text-sm" disabled type="url" />',
        '<input className="text-sm" disabled={true} />',
        '<input className="text-sm" readOnly value={props.message} />',
        '<input className="text-sm" style={{ fontSize: 16 }} />',
        '<textarea className="text-sm" style={props.style} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports a field that is disabled only some of the time", () => {
  const result = lint(rule, {
    [path]: page('<select className="text-xs" disabled={props.busy} />'),
  });

  expect(result[path]).toStrictEqual([
    "text-xs makes this <select> 12px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-xs, which keeps 16px on small screens.",
  ]);
});

test("replaces the small size when a sm: size is already written", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="text-xs sm:text-sm" type="email" />',
        '<textarea className="text-sm/6 sm:text-base/6" />',
        '<input className="!text-sm" type="search" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "text-xs makes this <input> 12px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base in place of text-xs, which keeps 16px on small screens.",
    "text-sm/6 makes this <textarea> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base/6 in place of text-sm/6, which keeps 16px on small screens.",
    "!text-sm makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write !text-base sm:!text-sm, which keeps 16px on small screens.",
  ]);
});

test("leaves a field that small screens never show", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="hidden text-sm md:block" type="search" />',
        '<input className="text-sm max-sm:hidden" type="search" />',
        '<div className="hidden items-center gap-2 lg:flex">',
        '  <select className="text-xs"><option>One</option></select>',
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports a field that small screens show some of the time", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="hidden text-sm peer-checked:block" type="search" />',
        '<div className="sm:hidden">',
        '  <select className="text-xs"><option>One</option></select>',
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(2);
});

test("reads the sizes the theme defines", () => {
  const result = lint(rule, {
    "src/app/globals.css": [
      '@import "tailwindcss";',
      "@theme {",
      "  --text-sm: 13px;",
      "  --text-sm--line-height: calc(20 / 13);",
      "  --text-base: 15px;",
      "  --text-16: 16px;",
      "  --text-caption: 0.75rem;",
      "}",
      "",
    ].join("\n"),
    [path]: page(
      [
        '<input className="text-sm" type="email" />',
        '<input className="text-base" type="email" />',
        '<select className="text-caption"><option>One</option></select>',
        '<input className="text-16" type="email" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "text-sm makes this <input> 13px, and iOS Safari zooms the page when a focused field is under 16px. Write text-16 sm:text-sm, which keeps 16px on small screens.",
    "text-base makes this <input> 15px, and iOS Safari zooms the page when a focused field is under 16px. Write text-16 sm:text-base, which keeps 16px on small screens.",
    "text-caption makes this <select> 12px, and iOS Safari zooms the page when a focused field is under 16px. Write text-16 sm:text-caption, which keeps 16px on small screens.",
  ]);
});

test("reads the theme nearest the field when the project has more than one", () => {
  const docs = "apps/docs/app/page.tsx";
  const web = "apps/web/app/page.tsx";
  const field = page('<input className="text-sm" type="email" />');
  const result = lint(rule, {
    "apps/docs/app/globals.css":
      '@import "tailwindcss";\n@theme {\n  --text-sm: 1rem;\n}\n',
    "apps/web/app/globals.css": '@import "tailwindcss";\n',
    [docs]: field,
    [web]: field,
  });

  expect(result[docs]).toStrictEqual([]);
  expect(result[web]).toStrictEqual([
    "text-sm makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-sm, which keeps 16px on small screens.",
  ]);
});

test("leaves sizes set inside a selector, which apply only there", () => {
  const result = lint(rule, {
    "src/app/globals.css": [
      '@import "tailwindcss";',
      ".theme-mono .theme-container {",
      "  --text-base: 0.85rem;",
      "  --text-sm: 0.8rem;",
      "}",
      "",
    ].join("\n"),
    [path]: page(
      [
        '<input className="text-base md:text-sm" type="email" />',
        '<input className="text-sm" type="email" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "text-sm makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:text-sm, which keeps 16px on small screens.",
  ]);
});

test("writes the 16px size as an arbitrary value when the theme has none", () => {
  const result = lint(rule, {
    "src/app/globals.css": "@theme {\n  --text-base: 0.9375rem;\n}\n",
    [path]: page('<textarea className="text-sm/6" />'),
  });

  expect(result[path]).toStrictEqual([
    "text-sm/6 makes this <textarea> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-[16px]/6 sm:text-sm/6, which keeps 16px on small screens.",
  ]);
});

test("leaves a size that a comment in the theme writes", () => {
  const field = page('<input className="text-base" />');

  expect(
    lint(rule, {
      "src/app/globals.css":
        '@import "tailwindcss";\n\n@theme {\n  --color-brand: #0055ff;\n  /* --text-base: 0.9375rem; */\n}\n',
      [path]: field,
    })[path],
  ).toStrictEqual([]);

  expect(
    lint(rule, {
      "src/app/globals.css":
        '@import "tailwindcss";\n\n/*\n@theme {\n  --text-base: 0.875rem;\n}\n*/\n',
      [path]: field,
    })[path],
  ).toStrictEqual([]);
});

test("avoids recommending text-base when the root makes it too small", () => {
  const result = lint(rule, {
    "src/app/globals.css": '@import "tailwindcss"; html { font-size: 14px }',
    [path]: page('<input className="text-base" />'),
  });
  expect(result[path]).toStrictEqual([
    "text-base makes this <input> 14px, and iOS Safari zooms the page when a focused field is under 16px. Write text-[16px] sm:text-base, which keeps 16px on small screens.",
  ]);
});
