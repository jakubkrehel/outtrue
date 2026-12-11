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

test("leaves a term inside a domain, path, handle, slug or call", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        '<p>Star us on github.com or follow @planetscale</p>\n      <input placeholder="oklch(0.8 0.1 200)" />\n      <p>Thanks for using oklch.fyi!</p>\n      <h1>/oklch-skill</h1>\n      <img alt="A diff of articles.png" src="/a.png" />\n      <p>Read the Articles on oklch, or github.</p>',
      ),
    },
    {
      terms: {
        articles: "issues",
        github: "GitHub",
        oklch: "OKLCH",
        planetscale: "PlanetScale",
      },
    },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"Articles" is written "issues" in this project\'s copy.',
    '"github" is written "GitHub" in this project\'s copy.',
    '"oklch" is written "OKLCH" in this project\'s copy.',
  ]);
});

test("reads an entity as it is written, the same in both linters", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        '<p>One &mdash; two, &copy; 2026</p>\n      <input placeholder="one &mdash; two" />',
      ),
    },
    { terms: { "&mdash;": "", "—": "", copy: "duplicate" } },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"&mdash;" is not used in this project\'s copy. Rewrite the sentence without it.',
    '"&mdash;" is not used in this project\'s copy. Rewrite the sentence without it.',
  ]);
});

test("reports nothing with no terms listed", () => {
  expect(
    lint(rule, { "src/app/page.tsx": page("<p>articles</p>") })[
      "src/app/page.tsx"
    ],
  ).toHaveLength(0);
});
