import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-theme-switch-transition";

const page = (body: string) =>
  `import { ThemeProvider } from "next-themes";\n\nexport default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a provider that lets transitions run", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<ThemeProvider attribute="class" />'].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<ThemeProvider> lets every transition run when the theme changes, so each color fades at its own speed. Add disableTransitionOnChange.",
  ]);
});

test("leaves a provider that turns them off", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<ThemeProvider attribute="class" disableTransitionOnChange />',
        "<ThemeProvider {...props} />",
        "<Other.ThemeProvider />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a forced theme, which never switches, and tests", () => {
  const result = lint(rule, {
    "src/app/marketing/layout.tsx": page(
      '<ThemeProvider attribute="class" forcedTheme="dark" />',
    ),
    "src/components/button.test.tsx": page(
      '<ThemeProvider attribute="class" />',
    ),
  });

  expect(result["src/app/marketing/layout.tsx"]).toHaveLength(0);
  expect(result["src/components/button.test.tsx"]).toHaveLength(0);
});

test("leaves a ThemeProvider of another package", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { ThemeProvider } from "@/theme";\n\nexport default function Fixture() {\n  return <ThemeProvider />;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a component parameter shadowing the import", () => {
  const path = "src/app/page.tsx";
  expect(
    lint(rule, {
      [path]:
        'import { ThemeProvider } from "next-themes"; function Inner({ThemeProvider}) { return <ThemeProvider />; }',
    })[path],
  ).toStrictEqual([]);
});
