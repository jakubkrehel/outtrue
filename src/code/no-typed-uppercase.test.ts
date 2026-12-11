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

test("names only the copy when the uppercase class is already set", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<h1 className="text-3xl tracking-wide uppercase">EDIT ARTICLE</h1>',
        '<div className={cn("uppercase", props.className)}><span>NEW ISSUE</span></div>',
        '<p className="md:uppercase">SIGN UP</p>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '"EDIT ARTICLE" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can\'t be restyled. Write "Edit article", which the uppercase class already shows in capitals.',
    '"NEW ISSUE" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can\'t be restyled. Write "New issue", which the uppercase class already shows in capitals.',
    '"SIGN UP" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can\'t be restyled. Write "Sign up" and add the uppercase class.',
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

test("leaves scripts without capitals and codes set apart by symbols", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>أنشئ ملف المسار وأعد البث إلى العميل.</p>",
        "<p>השתמשתי בבינה מלאכותית כדי לתרגם את הטקסט.</p>",
        "<span>JPG · 1.4 MB</span>",
        "<span>129 MB / 1000 MB</span>",
        "<span>SWIFT / IBAN</span>",
        "<span>OKLAB & SRGB</span>",
        "<span>OPENAI_API_KEY</span>",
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
