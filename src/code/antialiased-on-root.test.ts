import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/antialiased-on-root";

const path = "src/app/page.tsx";

test("reports antialiased below the root", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<p className="text-sm antialiased">Text</p>',
        '<Card className={cn("md:antialiased", "p-2")} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "antialiased on <p> smooths this element only, so the text beside it renders heavier. Set antialiased once on <html> or <body> and remove it here.",
    "md:antialiased on <Card> smooths this element only, so the text beside it renders heavier. Set antialiased once on <html> or <body> and remove it here.",
  ]);
});

test("leaves the root and other smoothing classes", () => {
  const result = lint(rule, {
    "src/app/layout.tsx":
      'export default function Layout({ children }: { children: string }) {\n  return (\n    <html className="antialiased" lang="en">\n      <body className="font-sans antialiased">{children}</body>\n    </html>\n  );\n}\n',
    [path]: page('<p className="subpixel-antialiased">Text</p>'),
  });

  expect(result["src/app/layout.tsx"]).toHaveLength(0);
  expect(result[path]).toHaveLength(0);
});

test("leaves a file that compares it with subpixel smoothing", () => {
  const result = lint(rule, {
    "src/app/classes.tsx": page(
      [
        '<div className="subpixel-antialiased">Subpixel rendering</div>',
        '<div className="antialiased">Antialiased rendering</div>',
      ].join("\n      "),
    ),
    "src/app/style.tsx": `const SUBPIXEL = { MozOsxFontSmoothing: "auto", WebkitFontSmoothing: "auto" } as const;\n\nexport default function Fixture(props: { before: boolean }) {\n  return <div className="antialiased" style={props.before ? SUBPIXEL : undefined}>Text</div>;\n}\n`,
  });

  expect(result["src/app/classes.tsx"]).toHaveLength(0);
  expect(result["src/app/style.tsx"]).toHaveLength(0);
});

test("reads smoothing set with CSS property names, as Solid writes it", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div style={{ "-webkit-font-smoothing": "auto" }}>Subpixel rendering</div>',
        '<div class="antialiased">Antialiased rendering</div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves the root that next/document and React Email render", () => {
  const result = lint(rule, {
    "src/emails/welcome.tsx":
      'import { Body, Html } from "@react-email/components";\n\nexport default function Welcome() {\n  return (\n    <Html>\n      <Body className="bg-white font-sans antialiased">Welcome</Body>\n    </Html>\n  );\n}\n',
    "src/pages/_document.tsx":
      'import { Head, Html, Main, NextScript } from "next/document";\n\nexport default function Document() {\n  return (\n    <Html className="antialiased" lang="en">\n      <Head />\n      <body>\n        <Main />\n        <NextScript />\n      </body>\n    </Html>\n  );\n}\n',
    [path]:
      'import { Body } from "@/components/typography";\n\nexport default function Fixture() {\n  return <Body className="antialiased">Text</Body>;\n}\n',
  });

  expect(result["src/emails/welcome.tsx"]).toHaveLength(0);
  expect(result["src/pages/_document.tsx"]).toHaveLength(0);
  expect(result[path]).toStrictEqual([
    "antialiased on <Body> smooths this element only, so the text beside it renders heavier. Set antialiased once on <html> or <body> and remove it here.",
  ]);
});

test("stays quiet on constants that name each other", () => {
  const result = lint(rule, {
    [path]:
      "const first: string = `antialiased ${second}`;\nconst second: string = `${first}`;\n\nexport default function Fixture() {\n  return <div className={first} />;\n}\n",
  });

  expect(result[path]).toStrictEqual([]);
});

test("leaves a component placed directly inside html, which renders the body", () => {
  const result = lint(rule, {
    "src/app/layout.tsx":
      'import { Body } from "@/components/body";\n\nexport default function Layout({ children }: { children: string }) {\n  return (\n    <html lang="en">\n      <Body className="antialiased">{children}</Body>\n    </html>\n  );\n}\n',
  });

  expect(result["src/app/layout.tsx"]).toHaveLength(0);
});

test("leaves test files, stories and fixtures, which do not ship", () => {
  const body = page('<div className="antialiased">Text</div>');
  const result = lint(rule, {
    "src/components/card.stories.tsx": body,
    "src/components/card.test.tsx": body,
    "test/fixtures/app/page.tsx": body,
  });

  expect(result["src/components/card.stories.tsx"]).toHaveLength(0);
  expect(result["src/components/card.test.tsx"]).toHaveLength(0);
  expect(result["test/fixtures/app/page.tsx"]).toHaveLength(0);
});

test("resolves imported roots before use and respects shadowing and unrelated modules", () => {
  const result = lint(rule, {
    [path]: `import Whatever from "constructor";
 const root = <Html className="antialiased"/>;
 import { Html } from "next/document";
 import { Body } from "@react-email/components";
 function Local(Body) { return <Body className="antialiased"/>; }`,
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("antialiased on <Body>"),
  ]);
});
