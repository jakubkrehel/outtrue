import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/antialiased-on-root";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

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

test("stays quiet on constants that name each other", () => {
  const result = lint(rule, {
    [path]:
      "const first: string = `antialiased ${second}`;\nconst second: string = `${first}`;\n\nexport default function Fixture() {\n  return <div className={first} />;\n}\n",
  });

  expect(result[path]).toStrictEqual([]);
});
