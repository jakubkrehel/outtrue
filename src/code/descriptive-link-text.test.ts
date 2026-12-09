import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/descriptive-link-text";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (text: string) =>
  `A link that reads "${text}" says nothing about where it goes, and screen-reader users move through a list of the page's links. Name the destination, such as "Read the billing docs".`;

test("reports a link whose whole text names no destination", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="/docs">Click here</a>',
        '<Link href="/exports">Learn more</Link>',
        '<a href="/blog">{"Read more"}</a>',
        '<a href="/docs">here.</a>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("Click here"),
    message("Learn more"),
    message("Read more"),
    message("here."),
  ]);
});

test("leaves a link that names where it goes or that it cannot read", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="/exports">Learn more about exports</a>',
        '<a href="/docs">Read the billing docs</a>',
        '<a href="/exports" aria-label="Learn more about exports">Learn more</a>',
        '<a href="/docs">Learn more <Arrow /></a>',
        '<a href="/docs">{props.message}</a>',
        '<a href="/docs" {...props}>Learn more</a>',
        "<button>Learn more</button>",
        "<p>Click here</p>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("takes the link elements and the texts as options", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        '<NavLink to="/docs">Details</NavLink>\n      <a href="/docs">Learn more</a>',
      ),
    },
    { links: ["NavLink"], texts: ["details"] },
  );

  expect(result[path]).toStrictEqual([message("Details")]);
});
