import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/dark-variant-matches-theme";

const page = (body: string) =>
  `import { cn } from "@/lib/utils";\n\nexport default function Fixture({ children }: { children: string }) {\n  return (\n    <section>\n      ${body}\n      {children}\n    </section>\n  );\n}\n`;

const MEDIA_TOKENS = `:root {
  --color-gray-100: oklch(1 0 0);
  --color-gray-1200: oklch(0.244 0 0);
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-gray-100: oklch(0.178 0 0);
    --color-gray-1200: oklch(0.949 0 0);
  }
}
`;

const CLASS_TOKENS = `:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
}
`;

test("reports a class variant over tokens that switch with prefers-color-scheme", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n@import "tw-animate-css";\n\n@custom-variant dark (&:is(.dark *));\n\n@layer base {\n${MEDIA_TOKENS}}\n`,
    "src/app/page.tsx": page(
      '<input className="bg-white text-gray-1200 dark:bg-gray-100" />\n      <div className="border dark:border-gray-400 dark:bg-gray-100">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "dark:bg-gray-100 follows the .dark class from @custom-variant dark, but the color tokens in src/app/globals.css switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under .dark.",
    "dark:border-gray-400 follows the .dark class from @custom-variant dark, but the color tokens in src/app/globals.css switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under .dark.",
  ]);
});

test("reports the default variant over tokens that switch with a class", () => {
  const result = lint(
    rule,
    {
      "app/globals.css": `@import "tailwindcss";\n\n${CLASS_TOKENS}`,
      "app/page.tsx": page(
        '<div className={cn("bg-background", "dark:bg-zinc-900")}>{children}</div>',
      ),
      "package.json": "{}",
    },
    undefined,
    { alias: { "@/": "" } },
  );

  expect(result["app/page.tsx"]).toStrictEqual([
    "dark:bg-zinc-900 follows prefers-color-scheme, but the color tokens in app/globals.css switch with the .dark class, so someone who picks light on a dark system gets dark: classes on light tokens. Add @custom-variant dark (&:where(.dark, .dark *)); to app/globals.css.",
  ]);
});

test("reports a class variant over tokens that switch with another selector", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:where(.dark, .dark *));\n\n:root { --surface: white; }\n[data-theme="dark"] { --surface: black; }\n\n@theme inline {\n  --color-surface: var(--surface);\n}\n`,
    "src/app/page.tsx": page('<p className="dark:text-white">{children}</p>'),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "dark:text-white follows the .dark class from @custom-variant dark, but the color tokens in src/app/globals.css switch with [data-theme=dark], so this class and the tokens disagree whenever only one of them is set. Write @custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *)); or move the dark tokens under .dark.",
  ]);
});

test("reports the first dark: class of each string, in cva variants and module constants", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n${MEDIA_TOKENS}`,
    "src/app/page.tsx": `import { cva } from "class-variance-authority";\n\nconst card = "rounded-xl hover:dark:bg-gray-100 dark:text-gray-1200";\n\nconst button = cva("px-3", {\n  variants: { tone: { muted: "not-dark:bg-gray-100" } },\n});\n\nexport function Card() {\n  return <div className={card} />;\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "hover:dark:bg-gray-100 follows the .dark class from @custom-variant dark, but the color tokens in src/app/globals.css switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under .dark.",
    "not-dark:bg-gray-100 follows the .dark class from @custom-variant dark, but the color tokens in src/app/globals.css switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under .dark.",
  ]);
});

test("reads the stylesheets named in theme and the files they import", () => {
  const result = lint(
    rule,
    {
      "src/app/globals.css": `@import "tailwindcss";\n${MEDIA_TOKENS}`,
      "src/styles/globals.css": `@import "tailwindcss";\n@import "./tokens.css";\n\n@custom-variant dark (&:where(.dark, .dark *));\n`,
      "src/styles/tokens.css": `@layer base {\n${MEDIA_TOKENS}}\n\n@theme inline {\n  --color-gray-100: var(--color-gray-100);\n}\n`,
      "src/app/page.tsx": page(
        '<div className="dark:bg-gray-100">{children}</div>',
      ),
    },
    { theme: ["src/styles/globals.css"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "dark:bg-gray-100 follows the .dark class from @custom-variant dark, but the color tokens in src/styles/globals.css switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under .dark.",
  ]);
});

test("names the stylesheet that imports tailwindcss when theme is not set", () => {
  const result = lint(rule, {
    "src/styles/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n${MEDIA_TOKENS}`,
    "src/app/page.tsx": page(
      '<div className="dark:bg-gray-100">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "dark:bg-gray-100 follows the .dark class from @custom-variant dark, but the color tokens in src/styles/globals.css switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under .dark.",
  ]);
});

test("reads class strings from the functions option", () => {
  const files = {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n${MEDIA_TOKENS}`,
    "src/app/page.tsx": `import { tw } from "@/lib/tw";\n\nexport const surface = tw("dark:bg-gray-100");\n`,
  };

  expect(lint(rule, files)["src/app/page.tsx"]).toHaveLength(0);
  expect(
    lint(rule, files, { functions: ["tw"] })["src/app/page.tsx"],
  ).toHaveLength(1);
});

test("accepts a variant and tokens that switch together", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:where(.dark, .dark *));\n\n${CLASS_TOKENS}`,
    "src/app/page.tsx": page(
      '<div className="dark:bg-zinc-900">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts a block variant and tokens under the same wrapper", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark {\n  @media screen {\n    &:where(.dark, .dark *) {\n      @slot;\n    }\n  }\n}\n\n@layer base {\n  :root, .light { --color-gray-100: oklch(0.991 0 0); }\n  @media screen {\n    .dark { --color-gray-100: oklch(0.178 0 0); }\n  }\n}\n`,
    "src/app/page.tsx": page(
      '<div className="dark:bg-gray-100">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts the default variant over tokens that switch with prefers-color-scheme", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n${MEDIA_TOKENS}`,
    "src/app/page.tsx": page(
      '<div className="dark:bg-gray-100">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts tokens that switch under both the class and prefers-color-scheme", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n${MEDIA_TOKENS}\n.dark {\n  --color-gray-100: oklch(0.178 0 0);\n}\n`,
    "src/app/page.tsx": page(
      '<div className="dark:bg-gray-100">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a subtree that sets the dark class itself", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n${MEDIA_TOKENS}`,
    "src/app/page.tsx": page(
      '<div className="dark bg-black">\n        <p className="dark:text-gray-1200">{children}</p>\n      </div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("stays quiet without a Tailwind 4 stylesheet it can read in full", () => {
  const page3 = page('<div className="dark:bg-gray-100">{children}</div>');
  const cases = [
    { "src/app/page.tsx": page3 },
    {
      "src/app/globals.css": `@tailwind base;\n@tailwind utilities;\n\n${CLASS_TOKENS}`,
      "src/app/page.tsx": page3,
    },
    {
      "package.json": '{ "devDependencies": { "tailwindcss": "^3.4.0" } }',
      "src/app/globals.css": `@import "tailwindcss";\n\n${CLASS_TOKENS}`,
      "src/app/page.tsx": page3,
    },
    {
      "src/app/globals.css": `@import "tailwindcss";\n@import "@acme/ui/theme.css";\n\n${CLASS_TOKENS}`,
      "src/app/page.tsx": page3,
    },
    {
      "src/app/globals.css": `@import "tailwindcss";\n@config "../../tailwind.config.ts";\n\n${CLASS_TOKENS}`,
      "src/app/page.tsx": page3,
    },
    {
      "src/app/globals.css": `@import "tailwindcss";\n@import "./dark.css" supports(color: oklch(0 0 0));\n\n${MEDIA_TOKENS}`,
      "src/app/dark.css": "@custom-variant dark (&:is(.dark *));\n",
      "src/app/page.tsx": page3,
    },
  ];

  for (const files of cases) {
    expect(lint(rule, files)["src/app/page.tsx"]).toHaveLength(0);
  }
});

test("leaves dark tokens that are not colors", () => {
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n:root { --shadow-card: 0 1px 2px black; }\n@media (prefers-color-scheme: dark) {\n  :root { --shadow-card: none; }\n}\n`,
    "src/app/page.tsx": page(
      '<div className="dark:bg-gray-100">{children}</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves test files", () => {
  const body = '<div className="dark:bg-gray-100">{children}</div>';
  const result = lint(rule, {
    "src/app/globals.css": `@import "tailwindcss";\n\n@custom-variant dark (&:is(.dark *));\n\n${MEDIA_TOKENS}`,
    "src/app/page.test.tsx": page(body),
    "src/app/page.tsx": page(body),
    "src/test/fixtures/page.tsx": page(body),
  });

  expect(result["src/app/page.test.tsx"]).toHaveLength(0);
  expect(result["src/test/fixtures/page.tsx"]).toHaveLength(0);
  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("reads the dark variant a stylesheet writes over the one it imports", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\n@import "./ui.css";\n\n@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));\n\n:root {\n  --surface: white;\n}\n\n[data-theme="dark"] {\n  --surface: black;\n}\n\n@theme inline {\n  --color-surface: var(--surface);\n}\n',
    "src/app/ui.css": "@custom-variant dark (&:is(.dark *));\n",
    "src/app/page.tsx": page('<p className="dark:text-white">x</p>'),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

test("leaves tokens that a section class redefines", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss";\n\n@theme {\n  --color-surface: #fff;\n  --color-ink: #111;\n}\n\n.section-dark {\n  --color-surface: #111;\n  --color-ink: #fff;\n}\n',
    "src/app/page.tsx": page(
      '<div className="bg-white text-gray-900 dark:bg-gray-900 dark:text-white">x</div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([]);
});

test("does not attribute a combined theme to its first file", () => {
  const result = lint(
    rule,
    {
      "src/tokens.css": "@theme { --radius-card: 1rem; }",
      "src/main.css": `@import "tailwindcss";\n${CLASS_TOKENS}`,
      "src/app/page.tsx": page('<div className="dark:bg-background"/>'),
    },
    { theme: ["src/tokens.css", "src/main.css"] },
  );
  expect(result["src/app/page.tsx"]).toStrictEqual([
    expect.stringContaining("color tokens in the configured theme switch"),
  ]);
});
