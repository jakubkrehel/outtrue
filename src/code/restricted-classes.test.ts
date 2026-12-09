import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/restricted-classes";

const options = {
  classes: {
    "group-hover:": "hover-hover:group-hover:",
    "hover:": "hover-hover:hover:",
    "tracking-*": "Letter spacing comes from the text styles.",
    "w-screen": "w-full",
  },
};

const page = (classes: string) =>
  `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

test("reports a variant written without its gate, and fixes it", () => {
  const code = page("p-2 md:hover:bg-gray-200 group-hover:opacity-100");
  const result = lint(rule, { "src/app/page.tsx": code }, options);

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "md:hover:bg-gray-200 uses hover: on its own, which this project does not write. Write md:hover-hover:hover:bg-gray-200.",
    "group-hover:opacity-100 uses group-hover: on its own, which this project does not write. Write hover-hover:group-hover:opacity-100.",
  ]);

  expect(fixed(rule, code, options)).toContain(
    'className="p-2 md:hover-hover:hover:bg-gray-200 hover-hover:group-hover:opacity-100"',
  );
});

test("reports a class, with its replacement or the advice", () => {
  const code = page("md:w-screen tracking-tight");
  const result = lint(rule, { "src/app/page.tsx": code }, options);

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "md:w-screen uses w-screen, which this project does not write. Write md:w-full.",
    "tracking-tight uses tracking-*, which this project does not write. Letter spacing comes from the text styles.",
  ]);

  expect(fixed(rule, code, options)).toContain(
    'className="md:w-full tracking-tight"',
  );
});

test("leaves the gated variant and unlisted classes", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        "hover-hover:hover:bg-gray-200 hover-hover:group-hover:opacity-100 focus-visible:ring-2 w-full",
      ),
    },
    options,
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports nothing with no classes listed", () => {
  expect(
    lint(rule, { "src/app/page.tsx": page("hover:bg-gray-200") })[
      "src/app/page.tsx"
    ],
  ).toHaveLength(0);
});
