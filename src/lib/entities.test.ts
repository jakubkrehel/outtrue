import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const component = (body: string) =>
  `export default function Fixture() {\n  return ${body};\n}\n`;

test("reads an entity in JSX text as the character it writes", () => {
  const capitals = lint("outtrue/no-typed-uppercase", {
    "src/app/page.tsx": component("<p>DON&apos;T PANIC&nbsp;NOW</p>"),
  });
  const link = lint("outtrue/descriptive-link-text", {
    "src/app/page.tsx": component('<a href="/docs">Read&nbsp;more</a>'),
  });

  expect(capitals["src/app/page.tsx"]).toStrictEqual([
    `"DON'T PANIC NOW" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can't be restyled. Write "Don't panic now" and add the uppercase class.`,
  ]);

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

test("keeps an entity in a string in braces as written", () => {
  const result = lint("outtrue/no-typed-uppercase", {
    "src/app/page.tsx": component('<p>{"SALT &amp; PEPPER"}</p>'),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
