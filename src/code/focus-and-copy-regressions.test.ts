import { expect, test } from "vitest";

import { fixed, lint, page } from "../rules/rule.test-utils.ts";

const path = "src/app/page.tsx";

test("visible-focus checks enabled controls and the last inline outline", () => {
  const code = page(`
    <a href={null} className="outline-none">Later</a>
    <button disabled={null} className="outline-none">Enabled</button>
    <button style={{outline:"none", ...{outline:"revert"}}}>Restored</button>
    <button className="outline-none" style={{outline:"revert"}}>Restored</button>
    <button style={{outline:"revert", ...{outline:"none"}}}>Removed</button>
  `);
  expect(lint("visible-focus", { [path]: code })[path]).toEqual([
    expect.stringContaining(
      "outline-none hides the focus ring on this <button>",
    ),
    expect.stringContaining('outline: "none" in the style'),
  ]);
});

test("descriptive-link-text leaves document targets and hidden links alone", () => {
  const code = page(`
    <a id="example">Learn more</a>
    <a hidden href="/docs">Click here</a>
    <a hidden={false} href="/docs">More</a>
    <a role="link">Here</a>
    <Button render={<a />}>Read more</Button>
  `);
  expect(lint("descriptive-link-text", { [path]: code })[path]).toEqual([
    expect.stringContaining('reads "More"'),
    expect.stringContaining('reads "Here"'),
    expect.stringContaining('reads "Read more"'),
  ]);
});

test("smart-punctuation protects string delimiters and Solid preformatted copy", () => {
  const code = page(`
    <div classList={{"whitespace-pre":true}}><span>What -- it</span></div>
    <input title='Wait -- what' />
    <input title="Wait -- what" />
    {toast('Wait -- what')}
    <p>Loading...</p>
  `);
  expect(fixed("smart-punctuation", code, { terms: { "—": "'" } })).toBe(
    code
      .replace('title="Wait -- what"', 'title="Wait \' what"')
      .replace("Loading...", "Loading…"),
  );
  expect(fixed("smart-punctuation", code)).toBe(
    code
      .replaceAll("Wait -- what", "Wait — what")
      .replace("Loading...", "Loading…"),
  );
});
