import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a step the theme does not define", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      "@theme {\n  --color-gray-100: #fff;\n  --color-gray-1200: #000;\n}\n",
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="border-red-450 bg-gray-150 bg-gray-50 text-gray-1200" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "border-red-450 names a step",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "bg-gray-150 names a step",
  );
});

test("reads tokens from a stylesheet the theme imports", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      '@import "tailwindcss";\n@import "../styles/tokens.css";\n',
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="bg-gray-13 text-gray-12" />\n  );\n}\n',
    "src/styles/tokens.css": "@theme {\n  --color-gray-12: #202020;\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "bg-gray-13 names a step",
  );
});

test("reports nothing when no theme file is found", () => {
  const result = lint("known-tokens", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="text-gray-12" />\n  );\n}\n',
    "src/styles/tokens.css": "@theme {\n  --color-gray-12: #202020;\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("finds the theme through the alias when the code sits at the root", () => {
  const result = lint(
    "known-tokens",
    {
      "app/globals.css": "@theme {\n  --color-gray-100: #fff;\n}\n",
      "app/page.tsx":
        'export default function Fixture() {\n  return <div className="bg-gray-150" />;\n}\n',
    },
    undefined,
    { alias: { "@/": "" } },
  );

  expect(result["app/page.tsx"]).toStrictEqual([
    "bg-gray-150 names a step the theme does not define, so it renders nothing. gray has 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950.",
  ]);
});

const page = (classes: string) =>
  `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

test("finds the theme in a stylesheet that imports tailwindcss", () => {
  const result = lint("known-tokens", {
    "src/app/page.tsx": page("bg-gray-150"),
    "src/styles/globals.css":
      '@import "tailwindcss";\n@theme {\n  --color-gray-150: #eee;\n}\n',
    "src/styles/unused.css": "@theme {\n  --color-gray-250: #ddd;\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);

  expect(
    lint("known-tokens", {
      "src/app/page.tsx": page("bg-gray-250"),
      "src/styles/globals.css": '@import "tailwindcss";\n',
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "bg-gray-250 names a step the theme does not define, so it renders nothing. gray has 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950.",
  ]);
});

test("reports a color name the theme does not define", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      '@import "tailwindcss";\n@theme inline {\n  --color-gray-background: #f5f5f5;\n  --color-foreground: #111;\n  --color-destructive: #e5484d;\n}\n',
    "src/app/page.tsx": page(
      "bg-red-background border-zin-500 text-destructive-foreground aria-pressed:*:[svg]:stroke-foregfill-foreground hover:bg-gray",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "bg-red-background names a color the theme does not define, so it renders nothing. red has 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950.",
    "border-zin-500 names a color the theme does not define, so it renders nothing. Write border-zinc-500.",
    "text-destructive-foreground names a color the theme does not define, so it renders nothing. Add --color-destructive-foreground to the theme, or write a color it defines.",
    "aria-pressed:*:[svg]:stroke-foregfill-foreground names a color the theme does not define, so it renders nothing. Write aria-pressed:*:[svg]:stroke-foreground, or add --color-foregfill-foreground to the theme.",
    "hover:bg-gray names a color the theme does not define, so it renders nothing. gray has 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950.",
  ]);
});

test("keeps the variant, opacity and important mark in the name it writes", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css": '@import "tailwindcss";\n',
    "src/app/page.tsx": page("md:!border-zin-500/50"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "md:!border-zin-500/50 names a color the theme does not define, so it renders nothing. Write md:!border-zinc-500/50.",
  ]);
});

test("leaves names the theme, Tailwind or the stylesheets define", () => {
  const result = lint("known-tokens", {
    "node_modules/tw-animate-css/dist/tw-animate.css":
      "@utility fill-mode-* {\n  animation-fill-mode: --value(--fill-mode-*);\n}\n",
    "node_modules/tw-animate-css/package.json": JSON.stringify({
      style: "./dist/tw-animate.css",
    }),
    "src/app/globals.css":
      '@import "tailwindcss";\n@import "tw-animate-css";\n@theme inline {\n  --color-primary: #000;\n  --color-background: #fff;\n  --background-color-surface-tinted: #fafafa;\n  --text-color-secondary: #666;\n  --text-display: 3rem;\n  --shadow-card: 0 1px 2px #0001;\n}\n@utility text-glow {\n  text-shadow: 0 0 4px currentColor;\n}\n@utility tab-* {\n  tab-size: --value(integer);\n}\n',
    "src/app/page.tsx": page(
      "data-closed:fill-mode-forwards text-3d-flip-char bg-surface-tinted text-secondary text-display shadow-card text-glow tab-4 bg-linear-to-r from-primary/20 via-50% to-transparent text-balance ring-offset-background border-x bg-blend-multiply decoration-wavy outline-offset-2 divide-y-reverse text-hero-gradient dark:bg-[radial-gradient(circle,var(--primary)/10%_0%,transparent_60%)] bg-mauve-500 text-md shadow-inner ring-inset fill-none stroke-current",
    ),
    "src/styles/marketing.css":
      ".text-hero-gradient {\n  background-image: linear-gradient(red, blue);\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("stays quiet when a plugin or an unread import may add colors or steps", () => {
  const classes = page("bg-base-200 text-primary-content bg-gray-150");

  for (const added of [
    '@plugin "daisyui";',
    '@plugin "./radix-colors.js";',
    '@import "@acme/tokens/theme.css";',
  ]) {
    expect(
      lint("known-tokens", {
        "src/app/globals.css": `@import "tailwindcss";\n${added}\n@theme {\n  --color-primary: #000;\n}\n`,
        "src/app/page.tsx": classes,
      })["src/app/page.tsx"],
    ).toStrictEqual([]);
  }

  expect(
    lint("known-tokens", {
      "src/app/globals.css":
        '@import "tailwindcss";\n@plugin "@tailwindcss/typography";\n@theme {\n  --color-primary: #000;\n}\n',
      "src/app/page.tsx": classes,
    })["src/app/page.tsx"],
  ).toHaveLength(2);
});

test("reads border-bs and border-be as the block sides of border", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      '@import "tailwindcss";\n@theme inline {\n  --color-foreground: #111;\n  --color-primary-foreground: #fff;\n}\n',
    "src/app/page.tsx": page(
      "border-bs-primary-foreground border-be-primary-foreground/50 border-bs-2 border-be-primaryy-foreground",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "border-be-primaryy-foreground names a color the theme does not define, so it renders nothing. Write border-be-primary-foreground.",
  ]);
});

test("stays quiet in a Tailwind 3 project, whose theme lives in its config", () => {
  const classes = page("bg-gray-150 bg-red-background");

  expect(
    lint("known-tokens", {
      "src/app/page.tsx": classes,
      "src/styles/globals.css":
        "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n",
    })["src/app/page.tsx"],
  ).toHaveLength(0);

  expect(
    lint("known-tokens", {
      "package.json": JSON.stringify({
        devDependencies: { tailwindcss: "^3.4.0" },
      }),
      "src/app/globals.css": "@theme {\n  --color-gray-100: #fff;\n}\n",
      "src/app/page.tsx": classes,
    })["src/app/page.tsx"],
  ).toHaveLength(0);

  expect(
    lint("known-tokens", {
      "src/app/globals.css":
        '@import "tailwindcss";\n@config "../../tailwind.config.js";\n',
      "src/app/page.tsx": classes,
    })["src/app/page.tsx"],
  ).toHaveLength(0);
});

test("reads a palette the theme resets as gone", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      '@import "tailwindcss";\n@theme {\n  --color-*: initial;\n  --color-gray-1: #fcfcfc;\n  --color-gray-12: #202020;\n}\n',
    "src/app/page.tsx": page("bg-gray-1 text-gray-500 border-red-500"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "text-gray-500 names a step the theme does not define, so it renders nothing. gray has 1, 12.",
    "border-red-500 names a color the theme does not define, so it renders nothing. Add --color-red-500 to the theme, or write a color it defines.",
  ]);
});

test("accepts a step the root's own namespace defines", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      '@import "tailwindcss";\n@theme {\n  --background-color-gray-150: #eee;\n}\n',
    "src/app/page.tsx": page("bg-gray-150 text-gray-150"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "text-gray-150 names a step the theme does not define, so it renders nothing. gray has 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950.",
  ]);
});

test("names a near spelling only for a one-letter slip of the same step", () => {
  const result = lint("known-tokens", {
    "src/app/globals.css":
      '@import "tailwindcss";\n@theme inline {\n  --color-primary: #000;\n  --color-fg: #111;\n  --color-ink: #222;\n}\n',
    "src/app/page.tsx": page(
      "bg-grey-500 text-primay bg-base-200 text-md text-link",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "bg-grey-500 names a color the theme does not define, so it renders nothing. Write bg-gray-500.",
    "text-primay names a color the theme does not define, so it renders nothing. Write text-primary.",
  ]);
});

test("reads the theme of the stylesheet whose folder holds the file", () => {
  const result = lint("known-tokens", {
    "src/components/card.tsx":
      'export default function Card() {\n  return <div className="text-gray-1000" />;\n}\n',
    "src/components/editor/editor.css": '@import "tailwindcss";\n',
    "src/index.css":
      '@import "tailwindcss";\n\n@theme {\n  --color-gray-1000: oklch(0.15 0 0);\n}\n',
  });

  expect(result["src/components/card.tsx"]).toStrictEqual([]);
});
