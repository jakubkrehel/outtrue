import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/forced-colors-focus";

const manifest = (version: string) =>
  JSON.stringify({ devDependencies: { tailwindcss: version } });

const page = (body: string, head = "") =>
  `${head}export default function Fixture(props: { kind: "editor" | "field"; open?: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const dropped = (token: string, erased: string, hidden: string) =>
  `${token} also removes the outline in forced-colors mode, which drops ${erased} as well, so someone using a Windows contrast theme sees no focus ring. Write ${hidden} in place of ${token}.`;

test("reports outline-none beside a focus style that forced colors erase", () => {
  const body = page(
    [
      '<input className="rounded-md border outline-none focus-visible:border-ring focus-visible:ring-[3px]" />',
      '<button className="focus:outline-none focus:bg-gray-100">Save</button>',
      '<a href="/" className="dark:focus-visible:outline-none focus-visible:shadow-md">Docs</a>',
      '<div role="option" tabIndex={0} aria-selected className="outline-none data-focus-visible:ring-2" />',
      "<textarea className={field} />",
    ].join("\n      "),
    'import { cva } from "class-variance-authority";\n\nconst field = "border outline-none focus-visible:border-gray-700";\n\nconst button = cva("group/button inline-flex outline-none", {\n  variants: {\n    variant: {\n      default: "bg-black focus-visible:ring-2",\n      ghost: "hover:bg-gray-100",\n    },\n  },\n});\n\n',
  );
  const result = lint(rule, {
    "apps/new/package.json": manifest("^4.1.0"),
    "apps/new/src/page.tsx": body,
    "apps/old/package.json": manifest("^3.4.0"),
    "apps/old/src/page.tsx": body,
    [path]: body,
  });

  expect(result["apps/new/src/page.tsx"]).toStrictEqual([
    dropped(
      "outline-none",
      "focus-visible:border-gray-700",
      "focus-visible:outline-hidden",
    ),
    dropped(
      "outline-none",
      "focus-visible:ring-2",
      "focus-visible:outline-hidden",
    ),
    dropped(
      "outline-none",
      "focus-visible:border-ring",
      "focus-visible:outline-hidden",
    ),
    dropped("focus:outline-none", "focus:bg-gray-100", "focus:outline-hidden"),
    dropped(
      "dark:focus-visible:outline-none",
      "focus-visible:shadow-md",
      "dark:focus-visible:outline-hidden",
    ),
    dropped(
      "outline-none",
      "data-focus-visible:ring-2",
      "focus-visible:outline-hidden",
    ),
  ]);
  expect(result["apps/old/src/page.tsx"]).toStrictEqual([]);
  expect(result[path]).toStrictEqual([]);
});

test("leaves a site whose focus still shows in forced-colors mode", () => {
  const result = lint(rule, {
    "package.json": manifest("^4.1.0"),
    [path]: page(
      [
        '<button className="outline-none focus-visible:ring-2 forced-colors:outline">Save</button>',
        '<button className="outline-none focus-visible:outline-hidden focus-visible:ring-2">Undo</button>',
        '<button className="focus-visible:outline-none focus-visible:ring-2 focus-visible:underline">Redo</button>',
        '<button className="outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:ring-2">Copy</button>',
        '<input className="border outline-none focus-visible:border-2 focus-visible:border-black" />',
        '<input className="outline-none focus-visible:ring-ring" />',
        '<input className="outline-none focus:border-gray-500" />',
        '<button className="hover:outline-none focus-visible:ring-2">Cut</button>',
        '<button className={props.open ? "outline-none" : "focus-visible:ring-4"}>Paste</button>',
        "<textarea className={variants[props.kind]} />",
        '<div className="has-focus-visible:outline-2"><input className="border outline-none focus-visible:border-gray-700" /></div>',
        '<a href="/" className="group outline-none focus-visible:bg-gray-100">Docs</a>',
        '<input type="checkbox" className="peer outline-none focus-visible:ring-2" />',
        '<span className="peer-focus-visible:underline">Remember me</span>',
        '<button className="outline-none focus-visible:ring-2">Print</button>',
      ].join("\n      "),
      'const variants = {\n  editor: "focus-visible:outline-none",\n  field: "border focus-visible:border-gray-700",\n};\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([
    dropped(
      "outline-none",
      "focus-visible:ring-2",
      "focus-visible:outline-hidden",
    ),
  ]);
});

test("reports an outline width that outline-none leaves without a style", () => {
  const result = lint(rule, {
    "package.json": manifest("^4.1.0"),
    [path]: page(
      [
        '<button className="outline-none focus-visible:outline-2 focus-visible:ring-2">Save</button>',
        '<div className="outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1" />',
        '<button className="[outline:none] focus-visible:outline-2 focus-visible:ring-2">Undo</button>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "outline-none sets the outline style to none, so focus-visible:outline-2 draws nothing, and forced-colors mode drops focus-visible:ring-2 too, so someone using a Windows contrast theme sees no focus ring. Add focus-visible:outline-solid.",
    "outline-none sets the outline style to none, so focus-visible:outline-1 draws nothing, and forced-colors mode drops focus-visible:ring-[3px] too, so someone using a Windows contrast theme sees no focus ring. Add focus-visible:outline-solid.",
  ]);
});

test("writes outline-hidden under the focus variant", () => {
  const code = page(
    [
      '<input className="border outline-none focus-visible:border-ring" />',
      '<button className="outline-none focus:bg-gray-100">Save</button>',
      '<button className="!outline-none focus-visible:ring-2">Undo</button>',
      '<a href="/" className="md:focus:outline-none md:focus:ring-2">Docs</a>',
      '<button className="outline-none hover:outline-2 focus-visible:ring-2">Copy</button>',
      "<input className={field} />",
    ].join("\n      "),
    'const field = "outline-none focus-visible:ring-2";\n\n',
  );

  expect(
    fixed(rule, code, undefined, { "package.json": manifest("^4.1.0") }),
  ).toBe(
    code
      .replace(
        "border outline-none focus-visible:border-ring",
        "border focus-visible:outline-hidden focus-visible:border-ring",
      )
      .replace(
        "outline-none focus:bg-gray-100",
        "focus:outline-hidden focus:bg-gray-100",
      )
      .replace(
        "!outline-none focus-visible:ring-2",
        "focus-visible:!outline-hidden focus-visible:ring-2",
      )
      .replace(
        "md:focus:outline-none md:focus:ring-2",
        "md:focus:outline-hidden md:focus:ring-2",
      ),
  );
});

test("leaves a site whose class a stylesheet styles on focus", () => {
  const result = lint(rule, {
    "package.json": manifest("^4.1.0"),
    "src/app/globals.css":
      '@import "tailwindcss";\n\n.link-outline:focus-visible {\n  outline: 2px solid;\n}\n',
    "src/app/field.css": ".field {\n  @apply focus:border-2;\n}\n",
    [path]: page(
      [
        '<a href="/" className="link-outline outline-none focus-visible:bg-gray-100">Docs</a>',
        '<input className="field border outline-none focus:border-gray-500" />',
        '<button className="outline-none focus-visible:ring-2">Save</button>',
      ].join("\n      "),
      'import "./field.css";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([
    dropped(
      "outline-none",
      "focus-visible:ring-2",
      "focus-visible:outline-hidden",
    ),
  ]);
});

test("leaves every site when a stylesheet rule outside a layer draws the focus ring", () => {
  const body = page(
    '<button className="outline-none focus-visible:ring-2">Save</button>',
  );
  const result = lint(rule, {
    "apps/ring/package.json": manifest("^4.1.0"),
    "apps/ring/src/app/globals.css":
      '@import "tailwindcss";\n\n:focus-visible {\n  outline: 2px solid;\n}\n',
    "apps/ring/src/app/page.tsx": body,
    "apps/base/package.json": manifest("^4.1.0"),
    "apps/base/src/app/globals.css":
      '@import "tailwindcss";\n\n@layer base {\n  :focus-visible {\n    outline: 2px solid;\n  }\n}\n',
    "apps/base/src/app/page.tsx": body,
  });

  expect(result["apps/ring/src/app/page.tsx"]).toStrictEqual([]);
  expect(result["apps/base/src/app/page.tsx"]).toStrictEqual([
    dropped(
      "outline-none",
      "focus-visible:ring-2",
      "focus-visible:outline-hidden",
    ),
  ]);
});

test("reads a class written with an HTML entity the same way in both linters", () => {
  const result = lint(rule, {
    "package.json": manifest("^4.1.0"),
    [path]: page(
      '<button className="outline-none&#32;focus-visible:ring-2">Save</button>',
    ),
  });

  expect(result[path]).toStrictEqual([
    dropped(
      "outline-none",
      "focus-visible:ring-2",
      "focus-visible:outline-hidden",
    ),
  ]);
});
