import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/copy-terms";

const options = {
  terms: {
    "...": "…",
    "—": "",
    articles: "issues",
    planetscale: "PlanetScale",
  },
};

const page = (body: string) =>
  `export default function Fixture() {\n  return (\n    <main>\n      ${body}\n    </main>\n  );\n}\n`;

test("reports a listed term in text and in copy attributes", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        '<p>Read the Articles — hosted on Planetscale</p>\n      <input placeholder="Search..." />\n      <p>{"All articles"}</p>',
      ),
    },
    options,
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"—" is not used in this project\'s copy. Rewrite the sentence without it.',
    '"Articles" is written "issues" in this project\'s copy.',
    '"Planetscale" is written "PlanetScale" in this project\'s copy.',
    '"..." is written "…" in this project\'s copy.',
    '"articles" is written "issues" in this project\'s copy.',
  ]);
});

test("leaves the right spelling, code, other attributes and longer words", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        '<p>PlanetScale issues… <code>npm i planetscale...</code></p>\n      <a className="articles" href="/articles">particles</a>\n      <pre><span>articles — all</span></pre>',
      ),
    },
    options,
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports nothing with no terms listed", () => {
  expect(
    lint(rule, { "src/app/page.tsx": page("<p>articles</p>") })[
      "src/app/page.tsx"
    ],
  ).toHaveLength(0);
});
