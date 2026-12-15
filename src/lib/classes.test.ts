import { describe, expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const CLASSES = "mt-[16px] rounded-none text-gray-900";

const FRAMEWORKS = {
  preact: (attribute: string) =>
    `import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return <Button ${attribute}="${CLASSES}">Save</Button>;\n}\n`,
  qwik: (attribute: string) =>
    `import { component$ } from "@builder.io/qwik";\nimport { Button } from "@/design-system/components/button";\n\nexport default component$(() => {\n  return <Button ${attribute}="${CLASSES}">Save</Button>;\n});\n`,
  solid: (attribute: string) =>
    `import type { Component } from "solid-js";\nimport { Button } from "@/design-system/components/button";\n\nconst Fixture: Component = () => (\n  <Button ${attribute}="${CLASSES}">Save</Button>\n);\n\nexport default Fixture;\n`,
};

describe.each(Object.entries(FRAMEWORKS))("%s", (_framework, fixture) => {
  test.each(["no-raw-values", "semantic-tokens-only"])(
    "%s reads class the same as className",
    (rule) => {
      const withClass = lint(rule, { "src/app/page.tsx": fixture("class") });
      const withClassName = lint(rule, {
        "src/app/page.tsx": fixture("className"),
      });

      expect(withClass["src/app/page.tsx"]).not.toHaveLength(0);

      expect(withClass).toStrictEqual(withClassName);
    },
  );

  test("layout-only-classname names the class attribute", () => {
    const result = lint("layout-only-classname", {
      "src/app/page.tsx": fixture("class"),
    });

    expect(result["src/app/page.tsx"]).toStrictEqual([
      "class on <Button> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-none, text-gray-900 restyle the component. Use a prop, or add a variant in @/design-system/components/button.",
    ]);
  });
});

const LONG = "This paragraph runs long enough to wrap onto a second line.";

const paragraph = (classes: string, before = "", props = "") =>
  `${before}export default function Fixture(${props}) {\n  return <p className={${classes}}>${LONG}</p>;\n}\n`;

const UNWRAPPED =
  "<p> can end with one word on its last line. Add text-pretty.";

test("reads no classes from a template that glues text to a value", () => {
  const result = lint("outtrue/text-wrap", {
    "src/app/constant.tsx": paragraph(
      "`text-${WRAP} mt-2`",
      'const WRAP = "pretty";\n\n',
    ),
    "src/app/condition.tsx": paragraph(
      '`text-${wide ? "pretty" : "balance"}`',
      "",
      "{ wide }: { wide: boolean }",
    ),
    "src/app/spaced.tsx": paragraph(
      "`${BASE} mt-2`",
      'const BASE = "p-4";\n\n',
    ),
  });

  expect(result).toStrictEqual({
    "src/app/condition.tsx": [],
    "src/app/constant.tsx": [],
    "src/app/spaced.tsx": [UNWRAPPED],
  });
});

test("reads a name declared again inside the component as unknown", () => {
  const result = lint("outtrue/text-wrap", {
    "src/app/local.tsx": `const styles = "mt-2";\n\nexport default function Fixture() {\n  const styles = pick();\n  return <p className={styles}>${LONG}</p>;\n}\n`,
    "src/app/module.tsx": paragraph("styles", 'const styles = "mt-2";\n\n'),
    "src/app/prop.tsx": paragraph(
      "styles",
      'const styles = "mt-2";\n\n',
      "{ styles }: { styles: string }",
    ),
  });

  expect(result).toStrictEqual({
    "src/app/local.tsx": [],
    "src/app/module.tsx": [UNWRAPPED],
    "src/app/prop.tsx": [],
  });
});

const card = (props: string) =>
  `const classes = "hover:scale-105";\n\nexport default function Card(${props}) {\n  return <div className={cn("transition-[transform]", classes)} />;\n}\n`;

test("leaves a module constant to the classes of the element that uses it", () => {
  const result = lint("outtrue/transition-covers-change", {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^4.1.0" },
    }),
    "src/app/module.tsx": card(""),
    "src/app/prop.tsx": card("{ classes }: { classes: string }"),
  });

  expect(result["src/app/module.tsx"]).toHaveLength(1);

  expect(result["src/app/prop.tsx"]).toHaveLength(0);
});

test("reads a module let as unknown, since it can be reassigned", () => {
  const result = lint("outtrue/text-wrap", {
    "src/app/page.tsx": paragraph(
      "styles",
      'let styles = "mt-2";\n\nif (globalThis.wide) {\n  styles = "text-pretty";\n}\n\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a computed key by its value, not by the name of its variable", () => {
  const classes = lint("outtrue/text-wrap", {
    "src/app/page.tsx": paragraph(
      "cn({ [wrap]: true })",
      "",
      "{ wrap }: { wrap: string }",
    ),
  });
  const style = lint("no-inline-style", {
    "src/app/page.tsx":
      'export default function Fixture({ edge }: { edge: "left" | "right" }) {\n  return <span style={{ [edge]: "calc(-1 * var(--reach))" }} />;\n}\n',
  });

  expect(classes["src/app/page.tsx"]).toHaveLength(0);

  expect(style["src/app/page.tsx"]).toHaveLength(0);
});

test("does not read a constant through an object key of the same name", () => {
  const result = lint("no-important", {
    "src/app/page.tsx":
      'const hidden = "Saved!";\n\nexport default function Toast({ open }: { open: boolean }) {\n  return <p className={cn({ hidden: !open })}>{hidden}</p>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("a fix keeps a class named like an object method", () => {
  expect(
    fixed(
      "prefer-shorthand",
      'export default function Fixture() {\n  return <div className="w-4 constructor h-4" />;\n}\n',
    ),
  ).toBe(
    'export default function Fixture() {\n  return <div className="size-4 constructor" />;\n}\n',
  );
});

const RAW =
  "uses a raw token, which says nothing about when to use it. Use the semantic variable for this role, or add one.";

test("reads a slot prop such as innerClassName the same as className, and reads cn() in it once", () => {
  const result = lint("semantic-tokens-only", {
    "src/app/page.tsx":
      'import { FramedCard } from "@/components/framed-card";\nimport styles from "./card.module.css";\n\nexport default function Fixture({ className }: { className?: string }) {\n  return (\n    <FramedCard\n      classNames={{ day: "bg-gray-300" }}\n      innerClassName={cn("relative bg-gray-100", className)}\n      strokeClassName="stroke-gray-200"\n      toastOptions={{ className: "bg-gray-400" }}\n      tooltipClassName={styles.tooltip}\n    />\n  );\n}\n',
    "src/design-system/components/spinner.tsx":
      'import { Loader } from "./loader";\n\nexport function Spinner() {\n  return <Loader spinnerClassName="text-gray-500" />;\n}\n',
  });

  expect(result).toStrictEqual({
    "src/app/page.tsx": [`bg-gray-100 ${RAW}`, `stroke-gray-200 ${RAW}`],
    "src/design-system/components/spinner.tsx": [],
  });
});

test("reads a class call inside a slot prop that holds a function on its own", () => {
  const result = lint("semantic-tokens-only", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <DataGrid\n      getRowClassName={() => cn("bg-gray-100")}\n      rowClassName={cn("bg-gray-200")}\n    />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    `bg-gray-100 ${RAW}`,
    `bg-gray-200 ${RAW}`,
  ]);
});

test("fixes and names a class in a slot prop", () => {
  const code =
    'export default function Fixture() {\n  return <UploadLogo iconClassName="w-5 h-5" inputClassName="md:w-[18rem]" />;\n}\n';

  expect(lint("no-raw-values", { "src/app/page.tsx": code })).toStrictEqual({
    "src/app/page.tsx": [
      "md:w-[18rem] hardcodes a length. 18rem is md:w-72 on the spacing scale.",
    ],
  });

  expect(fixed("prefer-shorthand", code)).toBe(
    'export default function Fixture() {\n  return <UploadLogo iconClassName="size-5" inputClassName="md:w-[18rem]" />;\n}\n',
  );

  expect(
    lint("no-template-classname", {
      "src/app/page.tsx":
        "export default function Fixture({ align }: { align: string }) {\n  return <Popover contentClassName={`p-2 ${align}`} />;\n}\n",
    }),
  ).toStrictEqual({
    "src/app/page.tsx": [
      "contentClassName is built with a template literal. Compose classes with cn().",
    ],
  });
});

const BANNED = {
  classes: { "icon-*": "Name a size.", "outline*": "Use a ring." },
};

test("reads the classes of a cva call and leaves the variant names that pick them", () => {
  const result = lint(
    "outtrue/restricted-classes",
    {
      "src/app/page.tsx":
        'const button = cva("outline-2", {\n  variants: {\n    variant: { outline: "outline-dashed" },\n    size: { "icon-sm": "size-8" },\n  },\n  compoundVariants: [\n    { variant: "outline", size: "icon-sm", class: "outline-offset-2" },\n  ],\n  defaultVariants: { variant: "outline", size: "icon-sm" },\n});\n\nexport default function Fixture() {\n  return (\n    <div\n      className={button({\n        variant: "outline",\n        size: "icon-sm",\n        className: "outline-hidden",\n      })}\n    />\n  );\n}\n',
    },
    BANNED,
  );

  expect(result["src/app/page.tsx"]).toStrictEqual(
    ["outline-2", "outline-dashed", "outline-offset-2", "outline-hidden"].map(
      (token) =>
        `${token} uses outline*, which this project does not write. Use a ring.`,
    ),
  );
});

test("reads the keys of an object passed to a call it does not know as classes", () => {
  const result = lint("semantic-tokens-only", {
    "src/app/page.tsx":
      'import cx from "classnames";\n\nexport default function Fixture({ active }: { active: boolean }) {\n  return <p className={cx("p-2", { "bg-gray-100": active })}>Saved</p>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([`bg-gray-100 ${RAW}`]);
});

test("leaves the variant names of tailwind-variants and of a constant passed to a variants call", () => {
  const result = lint(
    "outtrue/restricted-classes",
    {
      "src/app/page.tsx":
        'const card = tv({\n  slots: { base: "outline-2", icon: "size-4" },\n  variants: { size: { "icon-sm": { icon: "outline-dashed" } } },\n  compoundSlots: [{ slots: ["base", "icon"], size: "icon-sm", class: "outline-offset-2" }],\n});\n\nconst SMALL = { size: "icon-sm", variant: "outline" } as const;\n\nexport default function Fixture() {\n  return <div className={button(SMALL)} />;\n}\n',
    },
    { ...BANNED, functions: ["cn", "tv"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual(
    ["outline-2", "outline-dashed", "outline-offset-2"].map(
      (token) =>
        `${token} uses outline*, which this project does not write. Use a ring.`,
    ),
  );
});

test("leaves conditions and disabled keys untouched in class dictionaries", () => {
  const code = `export const el = <div className={cn(
    {"p-4": "p-[16px]", "p-[12px]": false},
    clsx({active: "p-[8px]"}),
    "p-[4px]" && "p-1",
    {"p-[20px]": active}
  )} />;`;
  expect(
    lint("no-raw-values", { "src/page.tsx": code })["src/page.tsx"],
  ).toEqual([expect.stringContaining("p-[20px]")]);
  expect(fixed("no-raw-values", code)).toBe(code);
});

test("only reads the selected class in a module object", () => {
  const code = `const styles = {safe:"p-2", bad:"p-[16px]", other:"p-[8px]"} as const;
  export const el = <><div className={styles.safe} /><div className={styles["bad"]} /><div className={styles[key]} /></>;`;
  expect(
    lint("no-raw-values", { "src/page.tsx": code })["src/page.tsx"],
  ).toEqual([expect.stringContaining("p-[16px]")]);
  expect(fixed("no-raw-values", code)).toBe(code);
});

test("reads class calls inside className and class callbacks once", () => {
  const result = lint("no-important", {
    "src/page.tsx": `export const el = <>
    <NavLink className={() => cn("!mt-0")} />
    <NavLink class={() => clsx("!mb-0")} />
    <NavLink className={cn("!mx-0")} />
  </>;`,
  });
  expect(result["src/page.tsx"]).toHaveLength(3);
});

test("only reads whole tokens around template expressions", () => {
  const code =
    'export const el = <div className={`p-[16px]${suffix} p-[8px] ${prefix}p-[12px] pre-${"p-[4px]"} ${"p-[20px]"}`} />;';
  expect(
    lint("no-raw-values", { "src/page.tsx": code })["src/page.tsx"],
  ).toEqual([
    expect.stringContaining("p-[8px]"),
    expect.stringContaining("p-[20px]"),
  ]);
});

test("keeps static array selections and variant definitions separate from conditions", () => {
  const code = `const sizes = ["!mt-1", "!mt-2"];
    const card = cva({base: "!mt-3", variants: {size: {sm: "!mt-4"}}});
    export const el = <div className={cn(sizes[1], {base: "!mt-5"})} />;`;
  expect(
    lint("no-important", { "src/page.tsx": code })["src/page.tsx"],
  ).toEqual([
    expect.stringContaining("!mt-2"),
    expect.stringContaining("!mt-3"),
    expect.stringContaining("!mt-4"),
  ]);
});

test("checks Solid classList keys on intrinsic elements and leaves conditions and component props alone", () => {
  const page = [
    '<div classList={{ "p-[16px] block!": active(), "h-[5px]": false, "p-4": lookup("w-[12px]") }} />',
    '<Widget classList={{ "h-[8px]": true }} />',
  ];
  const file = "src/Page.tsx";
  const code = `const page = <>\n${page.join("\n")}\n</>;`;
  expect(lint("no-raw-values", { [file]: code })[file]).toStrictEqual([
    "p-[16px] hardcodes a length. 16px is p-4 on the spacing scale.",
  ]);
  expect(lint("no-important", { [file]: code })[file]).toHaveLength(1);
});

test("reads tv slot classes by default without treating variant selectors as classes", () => {
  const file = "src/styles.ts";
  const code =
    'import { tv } from "tailwind-variants"; const button = tv({ slots: { icon: "p-[16px]" }, variants: { size: { "h-[9px]": { icon: "size-4" } } }, defaultVariants: { size: "h-[9px]" } });';
  expect(lint("no-raw-values", { [file]: code })[file]).toStrictEqual([
    "p-[16px] hardcodes a length. 16px is p-4 on the spacing scale.",
  ]);
  expect(
    lint("no-raw-values", { [file]: code }, { functions: ["cn"] })[file],
  ).toStrictEqual([]);
});

test("leaves a tv lookup unrelated to tailwind-variants alone", () => {
  const file = "src/channel.ts";
  const code = 'const tv = key => dict[key]; tv("p-[16px]");';
  expect(lint("no-raw-values", { [file]: code })[file]).toStrictEqual([]);
});

test("reads tv configs held in constants and skips string lookups and merge options", () => {
  const file = "src/styles.ts";
  const code = [
    'import {tv} from "tailwind-variants";',
    'const config = { base: "p-[16px]" } as const;',
    'const channel = "p-[24px]";',
    'tv(config, { "m-[8px]": true });',
    "tv(channel);",
  ].join("\n");
  expect(lint("no-raw-values", { [file]: code })[file]).toStrictEqual([
    "p-[16px] hardcodes a length. 16px is p-4 on the spacing scale.",
  ]);
});

test("does not infer hidden text from an unrelated tv helper", () => {
  const file = "src/Page.tsx";
  const code =
    'const tv = key => dict[key]; const el = <Button><XIcon/><span className={tv("hidden")}>Save</span></Button>;';
  expect(lint("icon-button-label", { [file]: code })[file]).toStrictEqual([]);
});

test("follows imported tv aliases without changing unrelated or shadowed lookup keys", () => {
  const page = [
    'import { tv as variants } from "tailwind-variants";',
    'import { tv } from "./channels";',
    'tv({base:"p-[16px]"});',
    'function render(variants) { return variants({base:"m-[8px]"}) }',
    'variants({base:"p-[12px]"});',
  ].join("\n");
  expect(fixed("no-raw-values", page)).toBe(page.replace("p-[12px]", "p-3"));
  const lookup = 'const tv=({base})=>dict[base]; tv({base:"p-[16px]"});';
  expect(fixed("no-raw-values", lookup)).toBe(lookup);
});

test("ignores an unrelated tv lookup even inside a JSX class helper", () => {
  const code =
    'const tv = key=>dict[key];const el=<div className={cn(tv("p-[16px]"))}/>';
  expect(lint("no-raw-values", { "src/App.tsx": code })["src/App.tsx"]).toEqual(
    [],
  );
});

test("only reads explicit class props in compound variants, even with quoted selectors", () => {
  const page = [
    'import { tv } from "tailwind-variants/lite";',
    'tv({ compoundVariants: [{ "w-[44px]": "blue", class: "p-[16px]" }] });',
    'cva("block", { compoundVariants: [{ "m-[8px]": true, className: "p-[12px]" }] });',
  ].join("\n");
  expect(
    lint("no-raw-values", { "src/page.ts": page })["src/page.ts"]?.map(
      (message) => message.split(" ")[0],
    ),
  ).toEqual(["p-[16px]", "p-[12px]"]);
});

test("checks nested class helpers in callbacks and leaves lookup arguments alone", () => {
  const page =
    'const styles = cn(lookup("m-[8px]"), items.map(x => cn("p-[16px]", x)));';
  expect(fixed("no-raw-values", page)).toBe(page.replace("p-[16px]", "p-4"));
});
