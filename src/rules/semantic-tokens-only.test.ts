import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

test("reports raw palette classes outside the design system", () => {
  const result = lint(
    "semantic-tokens-only",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return (\n    <div className="text-gray-900 md:bg-red-500/50" />\n  );\n}\n',
      "src/design-system/components/card.tsx":
        'export default function Fixture() {\n  return (\n    <div className="text-gray-900" />\n  );\n}\n',
    },
    {
      suggest: {
        "text-gray-900": "text-tertiary-foreground",
      },
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "Use the variable, text-tertiary-foreground",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "md:bg-red-500/50 uses a raw token",
  );

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(0);
});

test("fixes a raw token that has a suggested variable", () => {
  expect(
    fixed(
      "semantic-tokens-only",
      'export default function Fixture() {\n  return <p className="hover:text-gray-900/50 bg-gray-100 text-red-500" />;\n}\n',
      { suggest: { "bg-gray-100": "bg-muted", "text-gray-900": "text-ink" } },
    ),
  ).toContain('className="hover:text-ink/50 bg-muted text-red-500"');
});

test("keeps a modifier that has a slash of its own", () => {
  expect(
    fixed(
      "semantic-tokens-only",
      'export default function Fixture() {\n  return (\n    <p className="bg-blue-500/[calc(1/2)] text-gray-900/50" />\n  );\n}\n',
      { suggest: { "bg-blue-500": "bg-primary", "text-gray-900": "text-ink" } },
    ),
  ).toContain('className="bg-primary/[calc(1/2)] text-ink/50"');
});

test("skips an email, which renders outside the theme", () => {
  const email =
    'import { Section, Text } from "@react-email/components";\n\nexport default function Email() {\n  return (\n    <Section className="bg-neutral-50">\n      <Text className="text-neutral-600">Welcome</Text>\n    </Section>\n  );\n}\n';

  expect(
    lint("semantic-tokens-only", { "src/emails/welcome.tsx": email })[
      "src/emails/welcome.tsx"
    ],
  ).toHaveLength(0);

  expect(
    lint(
      "semantic-tokens-only",
      { "src/emails/welcome.tsx": email },
      { exempt: [] },
    )["src/emails/welcome.tsx"],
  ).toHaveLength(2);
});

test("keeps the variant, opacity and important modifier on the variable it names", () => {
  const code =
    'export default function Fixture() {\n  return <p className="hover:!text-gray-900/50 bg-gray-100/[.3]! md:bg-red-500" />;\n}\n';
  const suggest = { "bg-gray-100": "bg-muted", "text-gray-900": "text-ink" };

  expect(
    lint("semantic-tokens-only", { "src/app/page.tsx": code }, { suggest })[
      "src/app/page.tsx"
    ],
  ).toStrictEqual([
    "hover:!text-gray-900/50 uses a raw token. Use the variable, hover:!text-ink/50.",
    "bg-gray-100/[.3]! uses a raw token. Use the variable, bg-muted/[.3]!.",
    "md:bg-red-500 uses a raw token, which says nothing about when to use it. Use the semantic variable for this role, or add one.",
  ]);

  expect(fixed("semantic-tokens-only", code, { suggest })).toContain(
    'className="hover:!text-ink/50 bg-muted/[.3]! md:bg-red-500"',
  );
});
