import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";
import { unescaped } from "./entities.ts";

const component = (body: string) =>
  `export default function Fixture() {\n  return ${body};\n}\n`;

test("reads an entity in JSX text as the character it writes", () => {
  const link = lint("outtrue/descriptive-link-text", {
    "src/app/page.tsx": component('<a href="/docs">Read&nbsp;more</a>'),
  });

  expect(link["src/app/page.tsx"]).toStrictEqual([
    'A link that reads "Read more" says nothing about where it goes, and screen-reader users move through a list of the page\'s links. Name the destination, such as "Read the billing docs".',
  ]);
});

test("reads an entity in a JSX attribute as the character it writes", () => {
  const result = lint("outtrue/label-in-name", {
    "src/app/attribute.tsx": component(
      '<button aria-label="Tom&apos;s page">Tom\'s page</button>',
    ),
    "src/app/text.tsx": component(
      '<button aria-label="Tom\'s page">Tom&apos;s page</button>',
    ),
  });

  expect(result).toStrictEqual({
    "src/app/attribute.tsx": [],
    "src/app/text.tsx": [],
  });
});

test("reads a tab or newline entity in JSX text as whitespace", () => {
  const result = lint("outtrue/descriptive-link-text", {
    "src/app/newline.tsx": component('<a href="/docs">Read&NewLine;more</a>'),
    "src/app/tab.tsx": component('<a href="/docs">Read&Tab;more</a>'),
  });

  expect(result["src/app/newline.tsx"]).toHaveLength(1);
  expect(result["src/app/tab.tsx"]).toHaveLength(1);
});

test("reads a punctuation entity as the character it writes", () => {
  expect(unescaped("a&sol;b&comma;c&lpar;d&rpar;")).toBe("a/b,c(d)");
});

test("writes the replacement character for a numeric entity with no character", () => {
  expect(unescaped("&#0;&#xD800;&#x110000;")).toBe("\uFFFD\uFFFD\uFFFD");
});

test("keeps an entity in a string in braces as written", () => {
  const result = lint("outtrue/descriptive-link-text", {
    "src/app/page.tsx": component('<a href="/docs">{"Read&nbsp;more"}</a>'),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
