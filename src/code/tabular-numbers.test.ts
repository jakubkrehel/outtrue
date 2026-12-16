import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/tabular-numbers";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const standalone = (files: Record<string, string>) =>
  lint(rule, files, { standalone: true });

test("checks standalone formatted values when enabled", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      ["<span>{price.toFixed(2)}</span>"].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<span> shows a number from toFixed() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
  ]);
});

test("leaves tabular digits and what it cannot read", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      [
        '<span className="tabular-nums">{price.toFixed(2)}</span>',
        '<div className="font-mono"><span>{count.toLocaleString()}</span></div>',
        "<div className={props.className}><span>{price.toFixed(2)}</span></div>",
        "<Badge>{price.toFixed(2)}</Badge>",
        '<span className="font-berkeley-mono">{price.toFixed(2)}</span>',
        "<span>{name.trim()}</span>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a number in an element whose digits a stylesheet makes tabular", () => {
  const result = standalone({
    "src/app/globals.css":
      '@import "tailwindcss";\n\n@layer base {\n  td, :where(output) {\n    font-variant-numeric: tabular-nums;\n  }\n  dd {\n    @apply tabular-nums;\n  }\n}\n\n.stats span {\n  font-variant-numeric: tabular-nums;\n}\n\nbody {\n  font-feature-settings: "ss01";\n}\n',
    "src/app/page.tsx": page(
      [
        "<table><tbody><tr><td><span>{price.toFixed(2)}</span></td></tr></tbody></table>",
        "<output>{total.toFixed(2)}</output>",
        "<dl><dd>{count.toLocaleString()}</dd></dl>",
        "<span>{price.toFixed(2)}</span>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<span> shows a number from toFixed() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
  ]);
});

test("leaves every number when a stylesheet makes the digits tabular on body", () => {
  const result = standalone({
    "src/app/globals.css":
      '@import "tailwindcss";\n\nbody {\n  font-feature-settings: "tnum", "ss01";\n}\n',
    "src/app/page.tsx": page("<span>{price.toFixed(2)}</span>"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

const tabular = "td {\n  font-variant-numeric: tabular-nums;\n}\n";

const app = (globals: string) => ({
  "apps/web/package.json": JSON.stringify({ name: "web" }),
  "apps/web/src/app/globals.css": `${globals}\n@import "tailwindcss";\n`,
  "apps/web/src/app/page.tsx": page(
    "<table><tbody><tr><td>{price.toFixed(2)}</td></tr></tbody></table>",
  ),
  "packages/ui/package.json": JSON.stringify({ name: "@repo/ui" }),
  "packages/ui/src/base.css": tabular,
});

test("leaves digits made tabular in a stylesheet imported from another package", () => {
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
    "apps/web/node_modules/@repo/ui/base.css": tabular,
    "apps/web/node_modules/@repo/ui/package.json": JSON.stringify({
      exports: { "./base.css": "./base.css" },
      name: "@repo/ui",
    }),
  });

  expect(relative["apps/web/src/app/page.tsx"]).toStrictEqual([]);
  expect(aliasedImport["apps/web/src/app/page.tsx"]).toStrictEqual([]);
  expect(installed["apps/web/src/app/page.tsx"]).toStrictEqual([]);
});

test("reports digits a stylesheet imports only for reference", () => {
  const result = lint(
    rule,
    app('@import "../../../../packages/ui/src/base.css" reference;'),
  );

  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(1);
});

test("reports an element once however many numbers it shows", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      "<span>{used.toFixed(1)} / {total.toFixed(1)} GB</span>",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<span> shows a number from toFixed() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
  ]);
});

test("leaves monospaced elements, a title and digits set another way", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      [
        "<code>{price.toFixed(2)}</code>",
        "<kbd>{count.toLocaleString()}</kbd>",
        '<pre><span>{String(seconds).padStart(2, "0")}</span></pre>',
        "<title>{count.toLocaleString()}</title>",
        '<span className="[font-variant-numeric:tabular-nums]">{price.toFixed(2)}</span>',
        "<span className=\"[font-feature-settings:'tnum']\">{price.toFixed(2)}</span>",
        "<span className=\"font-features-['tnum']\">{price.toFixed(2)}</span>",
        '<span className="proportional-nums">{price.toFixed(2)}</span>',
        '<span style={{ fontVariantNumeric: "tabular-nums" }}>{price.toFixed(2)}</span>',
        '<div style={{ fontFamily: "monospace" }}><span>{price.toFixed(2)}</span></div>',
        "<span style={props.style}>{price.toFixed(2)}</span>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a style written with CSS property names, as Solid writes it", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      [
        '<span class="text-sm" style={{ "font-variant-numeric": "tabular-nums" }}>{price.toFixed(2)}</span>',
        '<div style={{ "font-family": "monospace" }}><span>{price.toFixed(2)}</span></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a figure in a sentence, which stays proportional", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      [
        "<p>You have sent {count.toLocaleString()} messages since you joined.</p>",
        "<p>You have <strong>{count.toLocaleString()}</strong> credits left this month.</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a date written in words, which has no digits", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      [
        '<span>{date.toLocaleString("en-US", { month: "long" })}</span>',
        '<span>{day.toLocaleString("en-US", { weekday: "short" })}</span>',
        '<span>{day.toLocaleString("en-US", { era: "short", weekday: "long" })}</span>',
        '<span>{date.toLocaleString("en-US", { day: "numeric", month: "short" })}</span>',
        '<span>{date.toLocaleString("en-US", { era: "short" })}</span>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<span> shows a number from toLocaleString() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
    "<span> shows a number from toLocaleString() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
  ]);
});

test("reads entities in the text the same way in both linters", () => {
  const result = standalone({
    "src/app/page.tsx": page(
      "<span>{used.toFixed(1)}&nbsp;GB&nbsp;of storage</span>",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<span> shows a number from toFixed() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
  ]);
});

test("leaves an image that ImageResponse renders, which reads no classes", () => {
  const result = standalone({
    "src/app/opengraph-image.tsx":
      'import { ImageResponse } from "next/og";\n\nexport default function Image() {\n  return new ImageResponse(<div style={{ display: "flex" }}><span>{stars.toLocaleString()}</span></div>);\n}\n',
  });

  expect(result["src/app/opengraph-image.tsx"]).toHaveLength(0);
});

test("leaves test files, stories and fixtures, which do not ship", () => {
  const body = page("<span>{price.toFixed(2)}</span>");
  const result = standalone({
    "src/components/price.stories.tsx": body,
    "src/components/price.test.tsx": body,
    "test/fixtures/app/page.tsx": body,
  });

  expect(result["src/components/price.stories.tsx"]).toHaveLength(0);
  expect(result["src/components/price.test.tsx"]).toHaveLength(0);
  expect(result["test/fixtures/app/page.tsx"]).toHaveLength(0);
});

test("leaves standalone values by default", () => {
  const code = page(
    [
      "<p>{count.toLocaleString()} words</p>",
      "<span>{price.toFixed(2)}</span>",
      '<span>{sku.padStart(6, "0")}</span>',
    ].join("\n"),
  );
  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([]);
});

test("checks numeric table cells and timers without opting in", () => {
  const code = page(
    [
      "<table><tbody><tr><td><span>{price.toFixed(2)}</span></td></tr></tbody></table>",
      '<div role="cell">{count.toLocaleString()}</div>',
      '<span role="timer">{elapsed.toFixed(1)}</span>',
      '<span>{String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}</span>',
    ].join("\n"),
  );
  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toHaveLength(4);
});

test("respects inherited tabular digits and prose in the default contexts", () => {
  const code = page(
    [
      '<table className="tabular-nums"><tbody><tr><td>{price.toFixed(2)}</td></tr></tbody></table>',
      '<div role="gridcell">You have sent {count.toLocaleString()} messages since you joined.</div>',
      '<span role="timer" className="font-mono">{elapsed.toFixed(1)}</span>',
    ].join("\n"),
  );
  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([]);
});
