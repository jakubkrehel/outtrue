import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-typed-uppercase";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports copy typed in capitals", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ["<button>SIGN IN</button>", '<span>{"VIEW API DOCS"}</span>'].join(
        "\n      ",
      ),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"SIGN IN" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can\'t be restyled. Write "Sign in" and add the uppercase class.',
    '"VIEW API DOCS" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can\'t be restyled. Write "View API docs" and add the uppercase class.',
  ]);
});

test("leaves acronyms, single words and code", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<span>HTML CSS</span>",
        "<span>NEW</span>",
        "<span>Sign in</span>",
        "<code>GET POST</code>",
        "<span>FAQ API</span>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves the words in allow", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(["<span>ACME CLOUD</span>"].join("\n      ")),
    },
    { allow: ["ACME", "CLOUD"] },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
