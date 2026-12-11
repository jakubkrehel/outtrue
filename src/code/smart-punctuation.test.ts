import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/smart-punctuation";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports keyboard punctuation in copy", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>Loading...</p>",
        "<p>Don't worry</p>",
        '<input placeholder="Search..." />',
        '<p>She said "hello" to me</p>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This copy has keyboard punctuation. Write … for three periods.",
    "This copy has keyboard punctuation. Write ’ for the apostrophe.",
    "This copy has keyboard punctuation. Write … for three periods.",
    "This copy has keyboard punctuation. Write “ and ” for the quotes.",
  ]);
});

test("leaves typographic marks, code and measurements", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<code>a...b</code>",
        "<p>Loading… don’t “worry”</p>",
        '<p>5" by 6" and &quot;quoted&quot;</p>',
        '<div data-range="a...b" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves code in a component or a pre line, and straight quotes in monospaced text", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<CodeBlockContent>{'console.log(\"title, no actions\")'}</CodeBlockContent>",
        "<Kbd>Ctrl...</Kbd>",
        '<li className="flex whitespace-pre"><span>import {"{"} Menu {"}"} from <b>"radix-ui"</b></span></li>',
        '<div className="font-mono"><span>Triggers on "make it feel better"</span></div>',
        '<div className={cn("p-4 font-berkeley-mono")}><p>Run "npm install" first</p></div>',
        '<div className={cn("font-mono", props.className)}><span>Triggers on "feels off"</span></div>',
        '<pre className={props.className}><span>{"Saving..."}</span></pre>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports other marks in monospaced text and copy in its attributes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<TextShimmer className="font-mono text-sm">Generating code...</TextShimmer>',
        '<figure aria-label="An agent at work while you\'re away" className="font-mono" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This copy has keyboard punctuation. Write … for three periods.",
    "This copy has keyboard punctuation. Write ’ for the apostrophe.",
  ]);
});

test("leaves the geresh and gershayim of Hebrew", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ["<p>צ'אט</p>", '<p>סה"כ ו-ארה"ב</p>'].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("writes the marks", () => {
  expect(
    fixed(rule, page('<p title="Wait...">Don\'t say "no"...</p>')),
  ).toContain('<p title="Wait…">Don’t say “no”…</p>');
});

test("reports a hyphen in a range and two hyphens for a dash", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>We ship in 5-7 days, express in 2-3 days.</p>",
        "<p>DNS changes can take up to 24-48 hours.</p>",
        '<p title="Ages 18-24">Cohort</p>',
        "<p>Pages 4-5.</p>",
        "<p>From $10-$20, or 10-20% off, in 2010-2020</p>",
        "<p>Wait -- what happened?</p>",
        "<p>Wait--what happened?</p>",
        "<p>Loading 1-3 files...</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This copy has keyboard punctuation. Write 5–7 for the range 5-7, 2–3 for the range 2-3.",
    "This copy has keyboard punctuation. Write 24–48 for the range 24-48.",
    "This copy has keyboard punctuation. Write 18–24 for the range 18-24.",
    "This copy has keyboard punctuation. Write 4–5 for the range 4-5.",
    "This copy has keyboard punctuation. Write $10–$20 for the range $10-$20, 10–20% for the range 10-20%, 2010–2020 for the range 2010-2020.",
    "This copy has keyboard punctuation. Write — for the two hyphens.",
    "This copy has keyboard punctuation. Write — for the two hyphens.",
    "This copy has keyboard punctuation. Write … for three periods, 1–3 for the range 1-3.",
  ]);
});

test("leaves numbers joined by a hyphen that are not a range, and flags", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input placeholder="(555) 123-4567" />',
        '<input placeholder="+1 (555) 123-4567" />',
        '<input placeholder="555-0100" />',
        "<p>Released 2024-01-15 and 2024-01.</p>",
        "<p>COVID-19 and the B-52s.</p>",
        "<p>Final score 3-1, a 1-1 draw.</p>",
        "<p>Open 9:00-17:00.</p>",
        "<p>Ran node --version and git log --oneline</p>",
        "<p>Version 1.2-3 and 1.5-2.5x.</p>",
        "<p>A 1-on-1 and a 24-hour window.</p>",
        "<p>Card 4242-4242-4242-4242, SSN 123-45-6789</p>",
        "<p>Invoice 2024-0001</p>",
        "<p>Bar Chart - Interactive</p>",
        '<p>{"A --- B and C --> D"}</p>',
        "<code>git log --oneline 1-2</code>",
        '<span className="font-mono">git log -- src 1-2</span>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("writes the dashes", () => {
  expect(
    fixed(
      rule,
      page('<p title="Ages 18-24">Ships in 5-7 days -- or 2-3...</p>'),
    ),
  ).toContain('<p title="Ages 18–24">Ships in 5–7 days — or 2–3…</p>');
});

test("writes each mark the way the copy-terms terms do", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          "<p>Wait -- what happened...</p>",
          "<p>Ships in 5-7 days</p>",
          "<p>Wait -- what</p>",
        ].join("\n      "),
      ),
    },
    { terms: { "...": "…", "–": " to ", "—": "", "…": "..." } },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This copy has keyboard punctuation. Rewrite the sentence without the two hyphens, since this project's copy does not use —.",
    "This copy has keyboard punctuation. Write 5 to 7 for the range 5-7.",
    "This copy has keyboard punctuation. Rewrite the sentence without the two hyphens, since this project's copy does not use —.",
  ]);
  expect(
    fixed(rule, page("<p>Wait -- what happened...</p>"), {
      terms: { "—": "" },
    }),
  ).toContain("<p>Wait -- what happened...</p>");
  expect(
    fixed(rule, page("<p>Wait -- what</p>"), { terms: { "—": "–" } }),
  ).toContain("<p>Wait – what</p>");
});

test("writes a dash the terms space as their own in place of the spaces around the hyphens", () => {
  expect(
    lint(
      rule,
      { "src/app/page.tsx": page("<p>Wait -- what</p>") },
      { terms: { "—": " – " } },
    )["src/app/page.tsx"],
  ).toStrictEqual([
    "This copy has keyboard punctuation. Write – for the two hyphens.",
  ]);
  expect(
    fixed(rule, page("<p>Wait -- what, and well--known</p>"), {
      terms: { "—": " – " },
    }),
  ).toContain("<p>Wait – what, and well – known</p>");
  expect(
    fixed(rule, page("<p>Wait -- what</p>"), { terms: { "—": ", " } }),
  ).toContain("<p>Wait, what</p>");
});

test("leaves code between backticks and reads toasts as copy", () => {
  expect(
    fixed(
      rule,
      page(
        '<ReactMarkdown>{`Pass \\`{...props}\\` to the part, then wait...`}</ReactMarkdown>\n      <Code onClick={() => toast("Copied...")} />',
      ),
    ),
  ).toContain(
    '<ReactMarkdown>{`Pass \\`{...props}\\` to the part, then wait…`}</ReactMarkdown>\n      <Code onClick={() => toast("Copied…")} />',
  );
});

test("reads a label in either branch of a condition as an attribute", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="font-mono">\n        <button title={props.className ? \'Say "yes"\' : "Save"} />\n      </div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This copy has keyboard punctuation. Write “ and ” for the quotes.",
  ]);
});

test("keeps literal addresses intact when fixing nearby punctuation", () => {
  const addresses =
    "https://example.com/a--b?q=2-5 or o'brien@example.com or xn--bcher-kva.example";
  const code = page(`<p>Try ${addresses} today...</p>`);
  expect(fixed(rule, code)).toBe(page(`<p>Try ${addresses} today…</p>`));
  expect(
    lint(rule, { "src/app/page.tsx": page(`<p>${addresses}</p>`) })[
      "src/app/page.tsx"
    ],
  ).toStrictEqual([]);
});
