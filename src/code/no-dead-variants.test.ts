import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-dead-variants";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a variant the element can never match", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input className="before:absolute" />',
        '<img alt="" className="after:block" />',
        '<a className="disabled:opacity-50" href="/" />',
        '<a className="enabled:hover:bg-gray-100" href="/" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "before:absolute does nothing on <input>, which is a replaced element and has no ::before. Put it on an element that wraps the <input>.",
    "after:block does nothing on <img>, which is a replaced element and has no ::after. Put it on an element that wraps the <img>.",
    "disabled:opacity-50 never applies, since <a> has no disabled state and :disabled does not match it. Write aria-disabled: and set aria-disabled on the link.",
    "enabled:hover:bg-gray-100 never applies, since <a> has no disabled state and :enabled does not match it. Remove enabled:.",
  ]);
});

test("leaves variants that can match", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input type="checkbox" className="before:block" />',
        '<div className="before:absolute" />',
        '<button className="disabled:opacity-50" />',
        '<a className="aria-disabled:opacity-50 group-disabled:opacity-50" href="/" />',
        '<input type={props.className} className="before:block" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
