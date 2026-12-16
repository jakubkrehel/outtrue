import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/text-wrap";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a heading and a paragraph with no wrapping style", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<h2>Design engineering for the rest of us</h2>",
        "<p>Your report is ready to download</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<h2> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.",
    "<p> can end with one word on its last line. Add text-pretty.",
  ]);
});

test("leaves a heading or paragraph whose wrapping a stylesheet sets for every one", () => {
  const result = lint(rule, {
    "src/styles/reset.css":
      "@layer base {\n  h1, h2, .title {\n    text-wrap: balance;\n  }\n  :where(p) {\n    @apply text-pretty;\n  }\n}\n\n.prose h3 {\n  text-wrap: balance;\n}\n",
    "src/app/page.tsx": page(
      [
        "<h1>Design engineering for the rest of us</h1>",
        "<h2>Design engineering for the rest of us</h2>",
        "<p>Your report is ready to download</p>",
        "<h3>Design engineering for the rest of us</h3>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<h3> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.",
  ]);
});

test("leaves every heading and paragraph when a stylesheet sets wrapping on body", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\n\nbody {\n  text-wrap: pretty;\n}\n',
    "src/app/page.tsx": page(
      [
        "<h2>Design engineering for the rest of us</h2>",
        "<p>Your report is ready to download</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

const wrapped =
  "h1, h2 {\n  @apply text-balance;\n}\n\np {\n  text-wrap: pretty;\n}\n";

const app = (globals: string) => ({
  "apps/web/package.json": JSON.stringify({ name: "web" }),
  "apps/web/src/app/globals.css": `${globals}\n@import "tailwindcss";\n`,
  "apps/web/src/app/page.tsx": page(
    [
      "<h2>Design engineering for the rest of us</h2>",
      "<p>Your report is ready to download</p>",
    ].join("\n      "),
  ),
  "packages/ui/package.json": JSON.stringify({ name: "@repo/ui" }),
  "packages/ui/src/base.css": wrapped,
});

test("leaves wrapping set in a stylesheet imported from another package", () => {
  const relative = lint(
    rule,
    app('@import "../../../../packages/ui/src/base.css";'),
  );
  const aliasedImport = lint(
    rule,
    app('@import "@ui/base.css";'),
    {},
    { alias: { "@/": "src/", "@ui/": "../../packages/ui/src/" } },
  );
  const installed = lint(rule, {
    ...app('@import "@repo/ui/base.css";'),
    "apps/web/node_modules/@repo/ui/base.css": wrapped,
    "apps/web/node_modules/@repo/ui/package.json": JSON.stringify({
      exports: { "./base.css": "./base.css" },
      name: "@repo/ui",
    }),
  });

  expect(relative["apps/web/src/app/page.tsx"]).toStrictEqual([]);
  expect(aliasedImport["apps/web/src/app/page.tsx"]).toStrictEqual([]);
  expect(installed["apps/web/src/app/page.tsx"]).toStrictEqual([]);
});

test("reports wrapping a stylesheet imports only for reference", () => {
  const result = lint(
    rule,
    app('@import "../../../../packages/ui/src/base.css" reference;'),
  );

  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(2);
});

test("leaves set wrapping, short text and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<h2 className="text-balance">Design engineering for the rest of us</h2>',
        "<h1>Pricing</h1>",
        "<p>{expense.name}</p>",
        "<h2>{group.label}</h2>",
        "<p>{member.userEmail}</p>",
        '<p className="truncate">Your report is ready to download</p>',
        '<div className="text-pretty"><p>Your report is ready to download</p></div>',
        "<p className={props.className}>Your report is ready to download</p>",
        "<span>Your report is ready to download</span>",
        "<h3 />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves wrapping set in style, in an arbitrary class or by a parent that does not wrap", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p style={{ textWrap: wrap }}>Your report is ready to download</p>",
        '<div style={{ whiteSpace: "nowrap" }}><p>Your report is ready to download</p></div>',
        "<p style={styles.description}>Your report is ready to download</p>",
        '<h2 className="[text-wrap:balance]">Manage your account settings</h2>',
        '<div className="truncate"><p>Your report is ready to download</p></div>',
        '<div className="whitespace-nowrap"><h3>Manage your account settings</h3></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a style written with CSS property names, as Solid writes it", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<h2 style={{ "text-wrap": "balance" }}>Manage your account settings</h2>',
        '<div style={{ "white-space": "nowrap" }}><p class="text-sm">Your report is ready to download</p></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a style written with as", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div style={{ "--cols": 3 } as CSSProperties}><h2>Pick a plan for your team</h2></div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<h2> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.",
  ]);
});

test("leaves short lines broken by hand", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>\n        PP Mondwest\n        <br />\n        Regular 400\n      </p>",
        '<h1>{"Pricing"}</h1>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads entities in the text the same way in both linters", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page("<h2>Hello&nbsp;big&nbsp;wide world</h2>"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<h2> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.",
  ]);
});

test("counts the words inside nested elements and leaves an element with no text", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<p>transitions<span className="text-tertiary">.dev</span></p>',
        '<h1><span className="text-faint">/</span>oklch-skill</h1>',
        '<h2>Deploy{" "}<span>-&gt;</span></h2>',
        "<h1><Logo /></h1>",
        '<p><img alt="" src="/a.png" /></p>',
        "<p><strong>Note:</strong> the export runs nightly</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<p> can end with one word on its last line. Add text-pretty.",
  ]);
});

test("counts the longer of the strings a condition picks", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<p>{saved ? "Saved" : "Not saved yet"}</p>',
        '<p role="status">{done && (<><Icon /> Account created</>)}</p>',
        '<p>{valid ? "The same color in each syntax." : "Out of gamut."}</p>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<p> can end with one word on its last line. Add text-pretty.",
  ]);
});

test("leaves an image that ImageResponse renders, which reads no classes", () => {
  const result = lint(rule, {
    "src/app/opengraph-image.tsx":
      'import { ImageResponse } from "next/og";\n\nexport default function Image() {\n  return new ImageResponse(\n    <div style={{ display: "flex" }}>\n      <h1 style={{ fontSize: 64 }}>Manage your account settings</h1>\n      <p>Built with React, TypeScript and Tailwind CSS.</p>\n    </div>,\n  );\n}\n',
  });

  expect(result["src/app/opengraph-image.tsx"]).toHaveLength(0);
});

test("leaves test files, stories and fixtures, which do not ship", () => {
  const body = page("<h2>Design engineering for the rest of us</h2>");
  const result = lint(rule, {
    "src/components/card.stories.tsx": body,
    "src/components/card.test.tsx": body,
    "test/fixtures/app/page.tsx": body,
  });

  expect(result["src/components/card.stories.tsx"]).toHaveLength(0);
  expect(result["src/components/card.test.tsx"]).toHaveLength(0);
  expect(result["test/fixtures/app/page.tsx"]).toHaveLength(0);
});

test("reads a class name declared in a switch case or by a var in a block, which the rule cannot see", () => {
  const pick = 'function pick() {\n  return "text-pretty";\n}\n';
  const result = lint(rule, {
    "src/app/switch.tsx": `const styles = "mt-2";\n\nexport default function Fixture({ kind }: { kind: string }) {\n  switch (kind) {\n    case "a":\n      const styles = pick();\n      return <p className={styles}>This paragraph runs long enough to wrap onto a second line.</p>;\n    default:\n      return null;\n  }\n}\n\n${pick}`,
    "src/app/var.tsx": `const styles = "mt-2";\n\nexport default function Fixture({ wide }: { wide: boolean }) {\n  if (wide) {\n    var styles = pick();\n  }\n  return <p className={styles}>This paragraph runs long enough to wrap onto a second line.</p>;\n}\n\n${pick}`,
    "src/app/loop.tsx": `const styles = "mt-2";\n\nexport default function Fixture({ rows }: { rows: string[] }) {\n  for (const row of rows) {\n    var styles = pick(row);\n  }\n  return <p className={styles}>This paragraph runs long enough to wrap onto a second line.</p>;\n}\n\nfunction pick(row: string) {\n  return row;\n}\n`,
    "src/app/module.tsx": `const styles = "mt-2";\n\nexport default function Fixture() {\n  return <p className={styles}>This paragraph runs long enough to wrap onto a second line.</p>;\n}\n`,
  });

  expect(result["src/app/switch.tsx"]).toHaveLength(0);

  expect(result["src/app/var.tsx"]).toHaveLength(0);

  expect(result["src/app/loop.tsx"]).toHaveLength(0);

  expect(result["src/app/module.tsx"]).toStrictEqual([
    "<p> can end with one word on its last line. Add text-pretty.",
  ]);
});

const words = (count: number) => "word ".repeat(count).trim();

test("distinguishes short descriptions from prose independently of source lines", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        `<p>${words(49)}</p>`,
        `<p>${words(25)} <em>${words(25)}</em></p>`,
        `<p>One two three ${"a".repeat(285)}</p>`,
        `<p>One two three ${"a".repeat(286)}</p>`,
        `<p>{\`${words(50)}\`}</p>`,
        '<div className="prose"><p>Four short words here</p></div>',
        `<p>{open ? "${words(50)}" : "Read this short introduction"}</p>`,
        '<div className="prose"><p>{article}</p><div className="not-prose"><p>Read this short introduction</p></div></div>',
        "<article><p>Read\nthis\nshort\ncard\ndescription</p></article>",
      ].join("\n"),
    ),
  });
  expect(result["src/app/page.tsx"]).toStrictEqual(
    Array(4).fill(
      "<p> can end with one word on its last line. Add text-pretty.",
    ),
  );
});
