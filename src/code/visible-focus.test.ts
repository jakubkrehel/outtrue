import { expect, test } from "vitest";

import { lint, manifest } from "../rules/rule.test-utils.ts";

const rule = "outtrue/visible-focus";

const page = (body: string, head = "") =>
  `${head}export default function Fixture(props: { className?: string; open?: boolean; focused?: boolean; isHighlighted?: boolean; isFocusVisible?: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const REPLACEMENT = "focus-visible:outline-2 focus-visible:outline-offset-2";

const hidden = (token: string, element: string) =>
  `${token} hides the focus ring on this ${element} and no other focus style is written, so a keyboard user can't see where focus is. Remove ${token} to keep the browser's ring, or replace it with ${REPLACEMENT}.`;

test("reports a focusable element whose outline is removed with nothing in its place", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="rounded-md outline-none">Save</button>',
        '<a href="/docs" className="focus:outline-none">Docs</a>',
        '<input type="checkbox" className="dark:focus-visible:outline-none" />',
        '<select className="md:outline-none"><option>One</option></select>',
        '<summary className="list-none outline-none">More</summary>',
        '<div role="spinbutton" tabIndex={0} aria-valuenow={1} className="outline-none" />',
        '<motion.button className="[outline:none]">Go</motion.button>',
      ].join("\n      "),
      'import { motion } from "motion/react";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([
    hidden("outline-none", "<button>"),
    hidden("focus:outline-none", "<a>"),
    hidden("dark:focus-visible:outline-none", "<input>"),
    hidden("md:outline-none", "<select>"),
    hidden("outline-none", "<summary>"),
    hidden("outline-none", "<div>"),
    hidden("[outline:none]", "<motion.button>"),
  ]);
});

test("names every removal, a removal kept in a constant and one written in the style", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="outline-none focus:outline-none">Save</button>',
        '<button className={cn(reset, "px-2")}>Undo</button>',
        '<button style={{ outline: "none" }}>Redo</button>',
        '<a href="/" style={{ outlineStyle: "none" }}>Home</a>',
      ].join("\n      "),
      'import { cn } from "@/lib/cn";\n\nconst reset = "rounded outline-none";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([
    `outline-none focus:outline-none hide the focus ring on this <button> and no other focus style is written, so a keyboard user can't see where focus is. Remove outline-none focus:outline-none to keep the browser's ring, or replace them with ${REPLACEMENT}.`,
    hidden("outline-none", "<button>"),
    `outline: "none" in the style hides the focus ring on this <button> and no other focus style is written, so a keyboard user can't see where focus is. Remove outline: "none" to keep the browser's ring.`,
    `outlineStyle: "none" in the style hides the focus ring on this <a> and no other focus style is written, so a keyboard user can't see where focus is. Remove outlineStyle: "none" to keep the browser's ring.`,
  ]);
});

test("reads outline-hidden and outline-0 as removals only on Tailwind 4", () => {
  const body = page(
    [
      '<button className="outline-hidden">Save</button>',
      '<button className="focus-visible:outline-0">Undo</button>',
    ].join("\n      "),
  );
  const result = lint(rule, {
    "apps/new/package.json": manifest("^4.1.0"),
    "apps/new/src/page.tsx": body,
    "apps/old/package.json": manifest("^3.4.0"),
    "apps/old/src/page.tsx": body,
    [path]: body,
  });

  expect(result["apps/new/src/page.tsx"]).toStrictEqual([
    hidden("outline-hidden", "<button>"),
    hidden("focus-visible:outline-0", "<button>"),
  ]);
  expect(result["apps/old/src/page.tsx"]).toStrictEqual([]);
  expect(result[path]).toStrictEqual([]);
});

const linked = (head: string, body: string) => page(body, `${head}\n\n`);

test("reads Link from next/link and the components in links", () => {
  const result = lint(
    rule,
    {
      "src/app/legacy.tsx": linked(
        'import Link from "next/link";',
        '<Link href="/" legacyBehavior className="outline-none"><a className="outline-none">Home</a></Link>',
      ),
      "src/app/nav.tsx": linked(
        'import { NavLink } from "@/components/nav-link";\nimport { Link } from "react-router";',
        '<NavLink href="/" className="outline-none">Home</NavLink>\n      <Link to="/" className="outline-none">Away</Link>',
      ),
      "src/app/renamed.tsx": linked(
        'import Anchor from "next/link";',
        '<Anchor href="/" className="focus:outline-none">Home</Anchor>',
      ),
      [path]: linked(
        'import Link from "next/link";',
        '<Link href="/" className="focus:outline-none">Home</Link>',
      ),
    },
    { links: ["NavLink"] },
  );

  expect(result[path]).toStrictEqual([hidden("focus:outline-none", "<Link>")]);
  expect(result["src/app/renamed.tsx"]).toStrictEqual([
    hidden("focus:outline-none", "<Anchor>"),
  ]);
  expect(result["src/app/nav.tsx"]).toStrictEqual([
    hidden("outline-none", "<NavLink>"),
  ]);
  expect(result["src/app/legacy.tsx"]).toStrictEqual([]);
});

test("leaves an element that shows focus another way", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="outline-none focus-visible:ring-2">Save</button>',
        '<button className="focus:outline-none focus-visible:outline-2">Undo</button>',
        '<div role="option" tabIndex={0} aria-selected className="outline-none aria-selected:bg-gray-100" />',
        '<button className="outline-none data-highlighted:bg-gray-100">Copy</button>',
        '<button className={cn("outline-none", props.focused && "bg-gray-100")}>Cut</button>',
        '<button className={cn("outline-none", props.isHighlighted ? "bg-gray-100" : "")}>Paste</button>',
        '<button className="outline-none" onFocus={() => {}}>Find</button>',
        '<motion.button className="outline-none" whileFocus={{ scale: 1.05 }}>Go</motion.button>',
        '<div onBlur={() => {}}><button className="outline-none">Stop</button></div>',
        '<button className="outline-none" style={{ boxShadow: props.isFocusVisible ? "0 0 0 2px black" : undefined }}>Undo</button>',
        '<button className="hover:outline-none">Open</button>',
        '<button className={props.open ? "outline-none" : ""}>Close</button>',
        '<button className="outline-none">Print</button>',
      ].join("\n      "),
      'import { motion } from "motion/react";\n\nimport { cn } from "@/lib/cn";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([hidden("outline-none", "<button>")]);
});

test("leaves an element the keyboard can't reach or can't see", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button disabled className="outline-none">Save</button>',
        '<button tabIndex={-1} className="outline-none">Undo</button>',
        '<div tabIndex={0} className="outline-none" />',
        '<div role="button" className="outline-none" />',
        '<a className="outline-none">Home</a>',
        '<button className="sr-only outline-none">Skip</button>',
        '<button className="hidden outline-none md:block">Menu</button>',
        '<button hidden className="outline-none">More</button>',
        '<button {...props} className="outline-none">Copy</button>',
        '<button className={cn("outline-none", props.className)}>Cut</button>',
        '<Trigger asChild><button className="outline-none">Paste</button></Trigger>',
        '<button className="outline-none">Print</button>',
      ].join("\n      "),
      'import { cn } from "@/lib/cn";\nimport { Trigger } from "@/components/trigger";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([hidden("outline-none", "<button>")]);
});

test("leaves an element whose focus a group, a peer or a relative draws", () => {
  const result = lint(rule, {
    "src/app/constant.tsx": page(
      '<button className="outline-none">Save</button>',
      'const ring = "group-focus-visible:ring-2";\n\n',
    ),
    [path]: page(
      [
        '<a href="/" className="group outline-none"><Frame focusRing="soft" /></a>',
        '<a href="/" className="group/card outline-none">Card</a>',
        '<input type="checkbox" className="peer outline-none" />',
        '<div className="focus-within:ring-2"><button className="outline-none">Save</button></div>',
        '<div className="has-focus-visible:outline-2"><select className="outline-none" /></div>',
        '<button className="outline-none"><span className="in-focus-visible:underline">Undo</span></button>',
        '<div className="group"><button className="outline-none">Copy</button><span className="group-has-focus-visible:opacity-100" /></div>',
        '<div className="focus-within:ring-2"><input /></div>',
        '<button className="outline-none">Paste</button>',
      ].join("\n      "),
      'import { Frame } from "@/components/frame";\n\n',
    ),
  });

  expect(result["src/app/constant.tsx"]).toStrictEqual([]);
  expect(result[path]).toStrictEqual([hidden("outline-none", "<button>")]);
});

test("leaves an element that a render function hands to a component", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Menu.Item>{({ active }) => <a href="/edit" className={cn(active && "bg-gray-100", "block focus:outline-none")}>Edit</a>}</Menu.Item>',
        '<Menu.Item>{({ active }) => { return <button className="outline-none">Copy</button>; }}</Menu.Item>',
        '<Item render={() => <a href="/" className="outline-none">Home</a>} />',
        '<ul>{[1, 2].map((n) => <li key={n}><a href="/" className="outline-none">Page</a></li>)}</ul>',
      ].join("\n      "),
      'import { Menu } from "@headlessui/react";\n\nimport { cn } from "@/lib/cn";\nimport { Item } from "@/components/item";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([hidden("outline-none", "<a>")]);
});

const dead = (removal: string, width: string, style: string) =>
  `${removal} sets the outline style to none on Tailwind 4, so ${width} draws no focus ring on this <button> and a keyboard user can't see where focus is. Add ${style}, or remove ${removal}.`;

test("reports an outline width that outline-none leaves without a style on Tailwind 4", () => {
  const body = page(
    [
      '<button className="outline-none focus-visible:outline-2 focus-visible:outline-blue-500">Save</button>',
      '<button className="outline-hidden md:focus:outline-[3px]">Undo</button>',
      '<button className="outline-none focus-visible:outline-2 focus-visible:outline-solid">Redo</button>',
      '<button className="[outline:none] focus-visible:outline-2">Copy</button>',
      '<button className="outline-none focus-visible:outline-blue-500">Cut</button>',
      '<button className="outline-none focus-visible:outline-2 focus-visible:bg-gray-100">Paste</button>',
    ].join("\n      "),
  );
  const result = lint(rule, {
    "apps/new/package.json": manifest("^4.1.0"),
    "apps/new/src/page.tsx": body,
    "apps/old/package.json": manifest("^3.4.0"),
    "apps/old/src/page.tsx": body,
  });

  expect(result["apps/new/src/page.tsx"]).toStrictEqual([
    dead(
      "outline-none",
      "focus-visible:outline-2",
      "focus-visible:outline-solid",
    ),
    dead("outline-hidden", "md:focus:outline-[3px]", "md:focus:outline-solid"),
  ]);
  expect(result["apps/old/src/page.tsx"]).toStrictEqual([]);
});

const SHEET = [
  '@import "tailwindcss";',
  '@import "./links.css";',
  "",
  "/* .commented:focus-visible { box-shadow: 0 0 0 2px black; } */",
  "",
  "@utility focus-ring {",
  "  &:focus-visible {",
  "    outline: 2px solid var(--color-blue-500);",
  "  }",
  "}",
  "",
  "@layer components {",
  "  .btn {",
  "    @apply rounded-md focus-visible:ring-2;",
  "  }",
  "}",
  "",
].join("\n");

test("leaves an element whose class a stylesheet styles on focus", () => {
  const result = lint(rule, {
    "src/app/globals.css": SHEET,
    "src/app/links.css":
      ".nav-link:focus-visible {\n  box-shadow: 0 0 0 2px black;\n}\n",
    "src/app/hero.css":
      '.badge::after {\n  content: "{";\n}\n\n.hero-trigger:focus-visible {\n  outline: 2px solid;\n}\n',
    [path]: page(
      [
        '<a href="/" className="nav-link focus:outline-none">Home</a>',
        '<button className="focus-ring outline-none">Save</button>',
        '<button className="btn outline-none">Undo</button>',
        '<button className="hero-trigger outline-none">Open</button>',
        '<a href="/" className="commented focus:outline-none">Docs</a>',
        '<button className="badge outline-none">Close</button>',
      ].join("\n      "),
      'import "./hero.css";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([
    hidden("focus:outline-none", "<a>"),
    hidden("outline-none", "<button>"),
  ]);
});

test("reads the stylesheets in theme", () => {
  const files = {
    "src/styles/main.css": ".tab:focus-visible {\n  outline: 2px solid;\n}\n",
    [path]: page('<button className="tab outline-none">Save</button>'),
  };

  expect(lint(rule, files)[path]).toStrictEqual([
    hidden("outline-none", "<button>"),
  ]);
  expect(
    lint(rule, files, { theme: ["src/styles/main.css"] })[path],
  ).toStrictEqual([]);
});

test("leaves every element when a stylesheet rule outside a layer draws the focus ring", () => {
  const body = page('<button className="outline-none">Save</button>');
  const result = lint(rule, {
    "apps/ring/package.json": "{}",
    "apps/ring/src/app/globals.css":
      '@import "tailwindcss";\n\n:focus-visible {\n  outline: 2px solid var(--color-blue-500);\n}\n',
    "apps/ring/src/app/page.tsx": body,
    "apps/shadow/package.json": "{}",
    "apps/shadow/src/app/globals.css":
      "a:focus-visible,\nbutton:focus-visible {\n  @apply ring-2 ring-blue-500;\n}\n",
    "apps/shadow/src/app/page.tsx": body,
    "apps/base/package.json": "{}",
    "apps/base/src/app/globals.css":
      "@layer base {\n  :focus-visible {\n    outline: 2px solid;\n  }\n}\n\nhtml:focus-within {\n  scroll-behavior: smooth;\n}\n\n:focus:not(:focus-visible) {\n  outline: none;\n}\n",
    "apps/base/src/app/page.tsx": body,
  });

  expect(result["apps/ring/src/app/page.tsx"]).toStrictEqual([]);
  expect(result["apps/shadow/src/app/page.tsx"]).toStrictEqual([]);
  expect(result["apps/base/src/app/page.tsx"]).toStrictEqual([
    hidden("outline-none", "<button>"),
  ]);
});

test("reports removed focus on text fields while preserving managed and styled fields", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="outline-none" />',
        '<input type="email" className="outline-none" />',
        '<textarea className="outline-none" />',
        '<input type="hidden" className="outline-none" />',
        '<input type={kind} className="outline-none" />',
        '<textarea disabled className="outline-none" />',
        '<input role="combobox" className="outline-none" />',
        '<input className="outline-none focus:border-blue-500" />',
        '<div className="focus-within:ring-2"><input className="outline-none" /></div>',
        '<input {...props} className="outline-none" />',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    hidden("outline-none", "<input>"),
    hidden("outline-none", "<input>"),
    hidden("outline-none", "<textarea>"),
  ]);
});

test("keeps a field's focus border in the theme without exempting unrelated controls", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\ninput:focus-visible { border-color: blue; }\ntextarea:focus { outline: none; }\n',
    [path]: page(
      [
        '<input className="outline-none" />',
        '<textarea className="outline-none" />',
        '<button className="outline-none">Save</button>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    hidden("outline-none", "<textarea>"),
    hidden("outline-none", "<button>"),
  ]);
});

test("matches focus styles to the control in theme and imported CSS", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\ninput:focus-visible { outline: 2px solid blue; }',
    "src/app/field.css": "textarea:focus-visible { border-color: blue; }",
    [path]: page(
      '<button className="outline-none">Save</button><input className="outline-none"/><textarea className="border outline-none"/>',
      'import "./field.css";\n',
    ),
  });
  expect(result[path]).toStrictEqual([hidden("outline-none", "<button>")]);
});

test("a class scoped to an input does not cover a button with the same class", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss"; input.field { &:focus-visible { outline: 2px solid blue; } }',
    [path]: page(
      '<input className="field outline-none"/><button className="field outline-none">Save</button>',
    ),
  });
  expect(result[path]).toStrictEqual([hidden("outline-none", "<button>")]);
});

test("a stylesheet removal does not replace a removed ring", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss"; .flat:focus { outline: none; }',
    [path]: page('<button className="flat outline-none">Save</button>'),
  });
  expect(result[path]).toStrictEqual([hidden("outline-none", "<button>")]);
});

test("allows a transparent text field to omit its inner outline", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="bg-transparent outline-none" />',
        '<input type="email" className="bg-transparent focus:outline-none" />',
        '<textarea className="bg-transparent outline-none" />',
        '<input className="bg-white outline-none" />',
        '<textarea className="bg-transparent dark:bg-black outline-none" />',
        '<input type="checkbox" className="bg-transparent outline-none" />',
        '<button className="bg-transparent outline-none">Save</button>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    hidden("outline-none", "<input>"),
    hidden("outline-none", "<textarea>"),
    hidden("outline-none", "<input>"),
    hidden("outline-none", "<button>"),
  ]);
});

test("checks fields whose arbitrary background overrides bg-transparent", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input className="bg-transparent [background-color:white]! outline-none" />',
        '<textarea className="bg-transparent dark:[background:black] outline-none" />',
        '<input className="bg-transparent [background-position:center] outline-none" />',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    hidden("outline-none", "<input>"),
    hidden("outline-none", "<textarea>"),
  ]);
});

test("a later outline style cannot restore a zero width", () => {
  const result = lint(rule, {
    [path]: page(
      '<button style={{outline: 0, outlineStyle: "solid"}}>Hidden</button><button style={{outline: 0, outlineWidth: 2}}>No style</button><button style={{outline: 0, outlineStyle: "solid", outlineWidth: 2}}>Visible</button>',
    ),
  });
  expect(result[path]).toHaveLength(2);
  expect(result[path]?.[0]).toContain("outline: 0");
});

test("inline longhands only override the matching outline removal", () => {
  const result = lint(rule, {
    "package.json": manifest("^4.1.0"),
    [path]: page(
      [
        '<button className="outline-none" style={{ outlineWidth: 2 }}>Save</button>',
        '<button className="outline-0" style={{ outlineStyle: "solid" }}>Undo</button>',
        '<button className="outline-none" style={{ outlineStyle: "solid" }}>Open</button>',
        '<button className="outline-0" style={{ outlineWidth: 2 }}>Print</button>',
        '<button className="outline-none" style={{ outline: "2px solid" }}>Find</button>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    hidden("outline-none", "<button>"),
    hidden("outline-0", "<button>"),
  ]);
});
