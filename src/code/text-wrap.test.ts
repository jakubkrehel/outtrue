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
        "<p>{description}</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<h2> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.",
    "<p> can end with one word on its last line. Add text-pretty.",
  ]);
});

test("leaves set wrapping, short text and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<h2 className="text-balance">Design engineering for the rest of us</h2>',
        "<h1>Pricing</h1>",
        '<p className="truncate">{description}</p>',
        '<div className="text-pretty"><p>{description}</p></div>',
        "<p className={props.className}>{description}</p>",
        "<span>{description}</span>",
        "<h3 />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
