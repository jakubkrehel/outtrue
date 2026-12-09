import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/tabular-numbers";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a formatted number in proportional digits", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ["<span>{price.toFixed(2)}</span>"].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<span> shows a number from toFixed() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.",
  ]);
});

test("leaves tabular digits and what it cannot read", () => {
  const result = lint(rule, {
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
