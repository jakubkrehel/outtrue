import { expect, test } from "vitest";

import { lint as runLint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/text-contrast";

// Keep the full WCAG regression suite on its original level.
function lint(
  files: Record<string, string>,
  options?: Record<string, unknown>,
) {
  return runLint(rule, files, { level: "AA", ...options });
}

const path = "src/app/page.tsx";

const STYLES = '@import "tailwindcss";\n';

const page = (body: string, head = "") =>
  `import { cn } from "@/lib/utils";\n${head}\nexport default function Fixture({ children, title }: { children: string; title: string }) {\n  return (\n    <main>\n      ${body}\n    </main>\n  );\n}\n`;

const lines = (...body: string[]) => body.join("\n      ");

const MEDIA_GRAYS = `${STYLES}
:root {
  --color-gray-100: oklch(1 0 0);
  --color-gray-1200: oklch(0.244 0 0);
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-gray-100: oklch(0.178 0 0);
    --color-gray-1200: oklch(0.949 0 0);
  }
}

@theme inline {
  --color-gray-100: var(--color-gray-100);
  --color-gray-1200: var(--color-gray-1200);
}
`;

const CLASS_GRAYS = `${STYLES}
@custom-variant dark (&:where(.dark, .dark *));

:root {
  --color-gray-100: oklch(1 0 0);
  --color-gray-1200: oklch(0.244 0 0);
}

.dark {
  --color-gray-100: oklch(0.178 0 0);
  --color-gray-1200: oklch(0.949 0 0);
}

@theme inline {
  --color-gray-100: var(--color-gray-100);
  --color-gray-1200: var(--color-gray-1200);
}
`;

function contrast(
  body: string,
  styles = STYLES,
  head = "",
  options?: Record<string, unknown>,
) {
  return lint(
    { "src/app/globals.css": styles, [path]: page(body, head) },
    options,
  )[path];
}

test("reports white text on a Tailwind 500 fill and names the step that passes", () => {
  expect(
    contrast(
      '<button className="rounded-md bg-red-500 px-3 py-2 text-sm font-medium text-white">Delete</button>',
    ),
  ).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("moves the text when it shares a hue with the background", () => {
  expect(
    contrast(
      lines(
        '<span className="rounded-full bg-green-100 px-2 text-xs text-green-500">Paid</span>',
        '<p className="rounded-md bg-red-50 px-2 py-1 text-red-500">{title}</p>',
      ),
    ),
  ).toStrictEqual([
    "text-green-500 on bg-green-100 measures 2.05:1, under the 4.5:1 that text needs. text-green-800 measures 6.45:1 on bg-green-100.",
    "text-red-500 on bg-red-50 measures 3.50:1, under the 4.5:1 that text needs. text-red-700 measures 5.87:1 on bg-red-50.",
  ]);
});

test("reports the pair in a variant map read by a button", () => {
  expect(
    contrast(
      "<button className={cn(variants[variant])}>{children}</button>",
      STYLES,
      'const variant = "danger" as "danger" | "secondary";\nconst variants = {\n  danger: "bg-red-500 text-white hover-hover:hover:not-disabled:bg-red-600",\n  secondary: "bg-gray-100 text-gray-900",\n} as const;\n',
    ),
  ).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("reports a cva variant and a conditional class with the classes always written", () => {
  expect(
    contrast(
      lines(
        "<button className={button({ intent })}>{children}</button>",
        '<p className={cn("text-white", title && "bg-sky-500")}>{title}</p>',
      ),
      STYLES,
      'import { cva } from "class-variance-authority";\n\nconst intent = "danger" as "danger" | "quiet";\nconst button = cva("rounded-md px-3", {\n  variants: {\n    intent: { danger: "bg-red-500 text-white", quiet: "bg-white text-gray-900" },\n  },\n});\n',
    ),
  ).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
    "text-white on bg-sky-500 measures 2.77:1, under the 4.5:1 that text needs. bg-sky-700 measures 5.85:1.",
  ]);
});

test("reports a component that passes its children through a spread", () => {
  const result = lint({
    "src/app/globals.css": STYLES,
    "src/components/button.tsx":
      'import { cn } from "@/lib/utils";\n\nexport function Button({ className, ...props }: React.ComponentProps<"button">) {\n  return <button className={cn("bg-red-500 text-white", className)} {...props} />;\n}\n',
  });

  expect(result["src/components/button.tsx"]).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("reports a pair that fails only in the dark theme and says which side changes", () => {
  expect(
    contrast(
      '<input className="rounded-lg bg-white px-3 text-gray-1200" />',
      MEDIA_GRAYS,
    ),
  ).toStrictEqual([
    "text-gray-1200 on bg-white measures 1.16:1 in the dark theme, under the 4.5:1 that text needs, because text-gray-1200 changes with the theme and bg-white does not. bg-gray-100 changes with the theme and measures 16.25:1.",
  ]);
});

test("reports a pair once when its dark: override repeats it", () => {
  expect(
    contrast(
      '<span className="bg-green-600 text-green-50 dark:bg-green-600 dark:text-green-50">Live</span>',
      CLASS_GRAYS,
    ),
  ).toStrictEqual([
    "text-green-50 on bg-green-600 measures 3.12:1, under the 4.5:1 that text needs. bg-green-700 measures 4.72:1.",
  ]);
});

test("fixes a shared text color in each theme it fails", () => {
  expect(
    contrast(
      lines(
        '<span className="bg-red-100 text-red-500 dark:bg-red-950">Failed</span>',
        '<span className="bg-green-100 text-green-500 dark:bg-green-950">Paid</span>',
      ),
      CLASS_GRAYS,
    ),
  ).toStrictEqual([
    "text-red-500 on bg-red-100 measures 3.13:1 in the light theme, under the 4.5:1 that text needs. text-red-700 dark:text-red-400 measures 5.25:1 on bg-red-100.",
    "text-red-500 on dark:bg-red-950 measures 4.23:1 in the dark theme, under the 4.5:1 that text needs. dark:text-red-400 measures 5.58:1 on dark:bg-red-950.",
    "text-green-500 on bg-green-100 measures 2.05:1 in the light theme, under the 4.5:1 that text needs. text-green-800 dark:text-green-500 measures 6.45:1 on bg-green-100.",
  ]);
});

test("reports theme tokens and suggests another token or the step the token points at", () => {
  expect(
    contrast(
      lines(
        '<div className="bg-muted p-2 text-muted-foreground">Saved</div>',
        '<p className="bg-hover text-secondary">{title}</p>',
        '<button className="bg-accent text-white">Sign in</button>',
        '<span className="bg-orange-100 text-warning">Pending</span>',
      ),
      `${STYLES}
@custom-variant dark (&:is(.dark, .dark *));

:root {
  --foreground: oklch(0.145 0 0);
  --muted: oklch(0.94 0 0);
  --muted-foreground: oklch(0.58 0 0);
}

.dark {
  --foreground: oklch(0.985 0 0);
  --muted: oklch(0.165 0 0);
  --muted-foreground: oklch(0.6 0 0);
}

@theme static {
  --color-gray-300: oklch(0.955 0 0);
  --color-gray-1100: oklch(0.54 0 0);
  --color-gray-1200: oklch(0.244 0 0);
}

@theme inline {
  --color-foreground: var(--foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --text-color-primary: var(--color-gray-1200);
  --text-color-secondary: var(--color-gray-1100);
  --background-color-hover: var(--color-gray-300);
  --color-accent: var(--color-sky-400);
  --color-warning: var(--color-orange-500);
}
`,
    ),
  ).toStrictEqual([
    "text-muted-foreground on bg-muted measures 3.59:1 in the light theme, under the 4.5:1 that text needs. text-foreground measures 16.59:1 on bg-muted.",
    "text-secondary on bg-hover measures 4.44:1, under the 4.5:1 that text needs. text-primary measures 14.27:1 on bg-hover.",
    "text-white on bg-accent measures 2.20:1, under the 4.5:1 that text needs. --color-accent points at --color-sky-400, and --color-sky-700 measures 5.85:1.",
    "text-warning on bg-orange-100 measures 2.52:1, under the 4.5:1 that text needs. --color-warning points at --color-orange-500, and --color-orange-700 measures 4.55:1 on bg-orange-100.",
  ]);
});

test("measures only the theme a dark or light class forces", () => {
  expect(
    contrast(
      lines(
        '<div className="dark"><span className="bg-white text-gray-1200">Dark</span></div>',
        '<div className="light"><span className="bg-white text-gray-1200">Light</span></div>',
      ),
      CLASS_GRAYS,
    ),
  ).toStrictEqual([
    "text-gray-1200 on bg-white measures 1.16:1, under the 4.5:1 that text needs. text-gray-100 measures 18.87:1 on bg-white.",
  ]);
});

test("reads text alpha, inputs and arbitrary colors", () => {
  expect(
    contrast(
      lines(
        '<p className="bg-white text-black/40">{title}</p>',
        '<input className="bg-white text-gray-300" />',
        '<input type="checkbox" className="bg-white text-gray-300" />',
        '<span className="bg-[#008FFF] text-white">NFT</span>',
      ),
    ),
  ).toStrictEqual([
    "text-black/40 on bg-white measures 2.85:1, under the 4.5:1 that text needs. Use a darker text color or a lighter background.",
    "text-gray-300 on bg-white measures 1.47:1, under the 4.5:1 that text needs. text-gray-500 measures 4.83:1 on bg-white.",
    "text-white on bg-[#008FFF] measures 3.30:1, under the 4.5:1 that text needs. Use a lighter text color or a darker background.",
  ]);
});

test("drops the threshold for large text and says when the size is unknown", () => {
  expect(
    contrast(
      lines(
        '<h2 className="bg-blue-500 text-3xl font-semibold text-white">Pricing</h2>',
        '<p className="bg-blue-500 text-xl font-bold text-white">{title}</p>',
        '<p className="bg-blue-500 text-lg font-bold text-white">{title}</p>',
        '<h2 className="bg-sky-400 text-white">{title}</h2>',
      ),
    ),
  ).toStrictEqual([
    "text-white on bg-blue-500 measures 3.76:1, under the 4.5:1 that text needs. bg-blue-600 measures 5.25:1.",
    "text-white on bg-sky-400 measures 2.20:1, under the 3:1 that even large text needs. bg-sky-700 measures 5.85:1.",
  ]);
});

test("reads sizes and paints from the stylesheet's own classes", () => {
  expect(
    contrast(
      lines(
        '<button className="btn-lg bg-blue-500 text-white">{title}</button>',
        '<button className="btn-sm bg-blue-500 text-white">{title}</button>',
        '<p className="surface text-white">{title}</p>',
      ),
      `${STYLES}
@layer components {
  .btn-lg {
    font-size: 1.5rem;
  }

  .btn-sm {
    font-size: 0.875rem;
  }

  .surface {
    background-color: var(--color-red-500);
  }
}
`,
    ),
  ).toStrictEqual([
    "text-white on bg-blue-500 measures 3.76:1, under the 4.5:1 that text needs. bg-blue-600 measures 5.25:1.",
  ]);
});

test("leaves inactive controls, translucent or image backgrounds and text drawn elsewhere", () => {
  expect(
    contrast(
      lines(
        '<button disabled className="bg-gray-100 text-gray-400">Save</button>',
        '<button aria-disabled="true" className="bg-gray-100 text-gray-400">Save</button>',
        '<fieldset disabled><button className="bg-gray-100 text-gray-400">Save</button></fieldset>',
        '<button className={cn("text-white", isDisabled ? "bg-gray-300" : "bg-blue-500")}>Save</button>',
        '<div className="bg-black/40 text-white backdrop-blur">{title}</div>',
        '<section className="bg-gray-100 bg-[url(/hero.jpg)] bg-cover text-white"><h1>Launch</h1></section>',
        '<div className="bg-neutral-900 text-neutral-500"><AnimatedShinyText>Introducing</AnimatedShinyText></div>',
        '<div className={cn(colorClasses[color])}><Icon className="size-5" /></div>',
        '<p className="text-gray-400">Optional</p>',
        '<span className="bg-red-500 text-white">&nbsp;</span>',
      ),
      STYLES,
      'const isDisabled = Math.random() > 0.5;\nconst color = "gray" as "gray" | "red";\nconst colorClasses = { gray: "bg-gray-300 text-gray-500", red: "bg-red-100 text-red-400" };\nconst Icon = () => null;\nconst AnimatedShinyText = ({ children }: { children: string }) => children;\n',
    ),
  ).toStrictEqual([]);
});

test("leaves text over a child that covers the background", () => {
  expect(
    contrast(
      lines(
        '<a className="relative bg-gray-200 text-white"><span className="absolute inset-0 bg-black/60" /><span className="relative">Read the story</span></a>',
        '<button className="relative bg-blue-500 text-white"><span className="absolute -top-1 -right-1 size-2 rounded-full bg-red-500" />Inbox</button>',
      ),
    ),
  ).toStrictEqual([
    "text-white on bg-blue-500 measures 3.76:1, under the 4.5:1 that text needs. bg-blue-600 measures 5.25:1.",
  ]);
});

test("leaves classes it cannot pin to one pair", () => {
  expect(
    contrast(
      lines(
        '<p className={cn(tone ? "bg-red-500" : "bg-white", strong ? "text-white" : "text-gray-300")}>{title}</p>',
        '<p className="bg-white text-gray-300 text-black">{title}</p>',
        '<p className="bg-white text-gray-300 opacity-50">{title}</p>',
        '<span className="sr-only bg-white text-gray-300">Close</span>',
        '<p className="bg-white text-gray-300" style={{ color: "black" }}>{title}</p>',
        '<p className="bg-white text-gray-300" {...rest}>{title}</p>',
        '<p className="bg-white text-gray-300 mix-blend-difference">{title}</p>',
        '<p className="bg-linear-to-r from-red-500 to-blue-500 bg-white text-gray-300">{title}</p>',
      ),
      STYLES,
      "const tone = Math.random() > 0.5;\nconst strong = Math.random() > 0.5;\nconst rest = {};\n",
    ),
  ).toStrictEqual([]);
});

test("leaves the branch that renders only an icon", () => {
  expect(
    contrast(
      '<button className={cn("rounded-full", assignee ? "bg-gray-900 text-white" : "bg-white text-gray-300")} type="button">{assignee ? assignee[0] : <IconUser aria-hidden className="size-3.5" />}</button>',
      STYLES,
      'const assignee = "Ann" as string | null;\nconst IconUser = (props: { className: string }) => null;\n',
    ),
  ).toStrictEqual([]);
});

test("leaves a state that its own conditions rule out", () => {
  expect(
    contrast(
      lines(
        '<kbd className={cn("text-sm text-gray-900", pressed && "text-white", pressed && variant === "default" && "bg-gray-900")}>K</kbd>',
        '<button className={cn("bg-white text-gray-900", selected && "bg-gray-900", selected  &&  "text-white")}>Pick</button>',
        '<button className={cn("bg-white", !selected && "text-gray-900", selected && "bg-gray-900 text-white")}>Pick</button>',
        "<button className={toggle({ intent, pressed })}>{children}</button>",
        '<button className={cn(press({ pressed }), pressed && "text-white")}>{children}</button>',
      ),
      STYLES,
      'import { cva } from "class-variance-authority";\n\nconst pressed = Math.random() > 0.5;\nconst selected = Math.random() > 0.5;\nconst variant = "default" as "default" | "raised";\nconst intent = "ghost" as "ghost" | "solid";\nconst toggle = cva("text-gray-900", {\n  variants: {\n    intent: { ghost: "", solid: "bg-gray-900 text-white" },\n    pressed: { false: "", true: "" },\n  },\n  compoundVariants: [{ className: "bg-gray-800", intent: "solid", pressed: true }],\n});\nconst press = cva("text-gray-900", {\n  variants: { pressed: { false: "bg-white", true: "bg-gray-900" } },\n});\n',
    ),
  ).toStrictEqual([]);
});

test("measures the classes that a condition brings along", () => {
  expect(
    contrast(
      lines(
        '<button className={cn("text-white", variant === "danger" && "bg-red-500", variant === "primary" && "bg-gray-900")}>Go</button>',
        '<button className={cn(button({ variant }), variant === "ghost" && "bg-gray-900")}>{children}</button>',
        '<button className={cn("bg-blue-500 text-white", isDisabled && "cursor-not-allowed", isDisabled && "bg-gray-100 text-gray-400")}>Save</button>',
      ),
      STYLES,
      'import { cva } from "class-variance-authority";\n\nconst isDisabled = Math.random() > 0.5;\nconst variant = "ghost" as "danger" | "ghost" | "primary";\nconst button = cva("px-2", {\n  variants: {\n    variant: { ghost: "text-gray-900", primary: "bg-gray-900 text-white" },\n  },\n});\n',
    ),
  ).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
    "text-gray-900 on bg-gray-900 measures 1.00:1, under the 4.5:1 that text needs. text-gray-400 measures 6.81:1 on bg-gray-900.",
    "text-white on bg-blue-500 measures 3.76:1, under the 4.5:1 that text needs. bg-blue-600 measures 5.25:1.",
  ]);
});

test("leaves test files", () => {
  const body = '<button className="bg-red-500 text-white">Delete</button>';
  const result = lint({
    "src/app/globals.css": STYLES,
    "src/app/page.test.tsx": page(body),
    "src/test/fixtures/page.tsx": page(body),
    [path]: page(body),
  });

  expect(result["src/app/page.test.tsx"]).toStrictEqual([]);
  expect(result["src/test/fixtures/page.tsx"]).toStrictEqual([]);
  expect(result[path]).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("leaves a library container whose parts paint their own text", () => {
  const result = lint({
    "src/app/globals.css": STYLES,
    "src/components/tabs.tsx":
      'import * as TabsPrimitive from "@radix-ui/react-tabs";\nimport { cn } from "@/lib/utils";\n\nexport function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {\n  return <TabsPrimitive.List className={cn("bg-gray-100 text-gray-400", className)} {...props} />;\n}\n\nexport function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {\n  return <TabsPrimitive.Trigger className={cn("text-gray-950 data-[state=active]:bg-white", className)} {...props} />;\n}\n',
    "src/components/menu.tsx":
      'import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";\nimport { cn } from "@/lib/utils";\n\nexport function MenuContent({ className, ...props }: React.ComponentProps<typeof MenuPrimitive.Content>) {\n  return <MenuPrimitive.Content className={cn("bg-zinc-950 text-zinc-950", className)} {...props} />;\n}\n\nexport function MenuItem({ className, ...props }: React.ComponentProps<typeof MenuPrimitive.Item>) {\n  return <MenuPrimitive.Item className={cn("px-2 focus:bg-zinc-100 focus:text-zinc-900", className)} {...props} />;\n}\n',
  });

  expect(result["src/components/tabs.tsx"]).toStrictEqual([]);
  expect(result["src/components/menu.tsx"]).toStrictEqual([
    "text-zinc-950 on bg-zinc-950 measures 1.00:1, under the 4.5:1 that text needs. text-zinc-400 measures 7.56:1 on bg-zinc-950.",
  ]);
});

test("leaves tokens that a scoped theme or a style prop redefines", () => {
  expect(
    contrast(
      lines(
        '<p className="bg-brand text-white">{title}</p>',
        '<p className="bg-accent text-white" style={{ "--color-accent": "black" } as React.CSSProperties}>{title}</p>',
      ),
      `${STYLES}
:root {
  --brand: oklch(0.8 0.1 240);
}

.theme-blue {
  --brand: oklch(0.4 0.2 260);
}

@theme inline {
  --color-brand: var(--brand);
}

@theme {
  --color-accent: oklch(0.8 0.1 240);
}
`,
    ),
  ).toStrictEqual([]);
});

test("stays quiet without a Tailwind 4 stylesheet it can read", () => {
  const body = '<button className="bg-red-500 text-white">Delete</button>';

  expect(lint({ [path]: page(body) })[path]).toStrictEqual([]);
  expect(
    contrast(body, `${STYLES}@config "../../tailwind.config.js";\n`),
  ).toStrictEqual([]);
});

test("uses the Tailwind 3 palette when the project depends on Tailwind 3", () => {
  const files = {
    "src/app/globals.css":
      "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n",
    [path]: page('<span className="bg-indigo-500 text-white">New</span>'),
    "tailwind.config.js":
      'module.exports = { content: ["./src/**/*.tsx"], theme: { extend: {} } };\n',
  };

  expect(
    contrast('<span className="bg-indigo-500 text-white">New</span>'),
  ).toStrictEqual([]);
  expect(
    lint({
      ...files,
      "package.json": JSON.stringify({
        devDependencies: { tailwindcss: "^3.4.0" },
      }),
    })[path],
  ).toStrictEqual([
    "text-white on bg-indigo-500 measures 4.47:1, under the 4.5:1 that text needs. bg-indigo-600 measures 6.28:1.",
  ]);
  expect(
    lint({
      ...files,
      "package.json": JSON.stringify({
        devDependencies: { tailwindcss: "^3.4.0" },
      }),
      "tailwind.config.js":
        'module.exports = { content: ["./src/**/*.tsx"], theme: { colors: { indigo: { 500: "#000" } } } };\n',
    })[path],
  ).toStrictEqual([]);
});

test("holds text to 7:1 at level AAA", () => {
  expect(
    contrast('<p className="bg-blue-600 text-white">{title}</p>', STYLES, "", {
      level: "AAA",
    }),
  ).toStrictEqual([
    "text-white on bg-blue-600 measures 5.26:1, under the 7:1 that text needs at AAA. bg-blue-800 measures 8.83:1.",
  ]);
});

test("measures only the appearances it is given", () => {
  expect(
    contrast(
      '<input className="rounded-lg bg-white px-3 text-gray-1200" />',
      MEDIA_GRAYS,
      "",
      { appearances: ["light"] },
    ),
  ).toStrictEqual([]);
});

test("reads the theme from the stylesheets it is given", () => {
  const result = lint(
    {
      "src/app/globals.css": STYLES,
      "src/styles/globals.css": `${STYLES}@import "./tokens.css";\n`,
      "src/styles/tokens.css":
        "@theme inline {\n  --color-accent: var(--color-sky-400);\n}\n",
      [path]: page('<button className="bg-accent text-white">Sign in</button>'),
    },
    { theme: ["src/styles/globals.css"] },
  );

  expect(result[path]).toStrictEqual([
    "text-white on bg-accent measures 2.20:1, under the 4.5:1 that text needs. --color-accent points at --color-sky-400, and --color-sky-700 measures 5.85:1.",
  ]);
});

test("reads the class functions it is given", () => {
  const body =
    '<button className={tw("bg-red-500", "text-white")}>Delete</button>';
  const head = 'const tw = (...classes: string[]) => classes.join(" ");\n';

  expect(contrast(body, STYLES, head)).toStrictEqual([]);
  expect(
    contrast(body, STYLES, head, { functions: ["cn", "tw"] }),
  ).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("reads each Tailwind 3 app's own stylesheet when their configs match", () => {
  const manifest = JSON.stringify({
    devDependencies: { tailwindcss: "^3.4.0" },
  });
  const config =
    'module.exports = { content: ["./src/**/*.tsx"], theme: { extend: {} }, plugins: [] };\n';
  const layers =
    "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n";
  const title = page('<p className="bg-white text-2xl text-red-500">Title</p>');
  const result = lint({
    "apps/a/package.json": manifest,
    "apps/a/src/app/globals.css": `${layers}\nhtml {\n  font-size: 62.5%;\n}\n`,
    "apps/a/src/app/page.tsx": title,
    "apps/a/tailwind.config.js": config,
    "apps/b/package.json": manifest,
    "apps/b/src/app/globals.css": layers,
    "apps/b/src/app/page.tsx": title,
    "apps/b/tailwind.config.js": config,
  });

  expect(result["apps/a/src/app/page.tsx"]).toStrictEqual([
    "text-red-500 on bg-white measures 3.76:1, under the 4.5:1 that text needs. text-red-600 measures 4.82:1 on bg-white.",
  ]);

  expect(result["apps/b/src/app/page.tsx"]).toStrictEqual([]);
});

test("lets a stylesheet override the tokens it imports", () => {
  const result = lint({
    "src/app/globals.css": `${STYLES}@import "./tokens.css";\n\n@theme inline {\n  --color-ink: #595959;\n}\n`,
    "src/app/tokens.css": "@theme inline {\n  --color-ink: #aaaaaa;\n}\n",
    [path]: page('<p className="bg-white text-ink">{title}</p>'),
  });

  expect(result[path]).toStrictEqual([]);
});

test("keeps the stylesheet that a CSS module imports for reference as the theme", () => {
  const result = lint({
    "src/app/globals.css": STYLES,
    "src/components/editor/editor.module.css":
      '@import "../../app/globals.css" reference;\n\n.editor {\n  @apply p-2;\n}\n',
    [path]: page('<button className="bg-red-500 text-white">Delete</button>'),
  });

  expect(result[path]).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("leaves tokens that a section class redefines", () => {
  expect(
    contrast(
      '<p className="bg-surface text-gray-300">{title}</p>',
      `${STYLES}
@theme {
  --color-surface: #fff;
  --color-ink: #111;
}

.section-dark {
  --color-surface: #111;
  --color-ink: #fff;
}
`,
    ),
  ).toStrictEqual([]);
});

test("checks only the selected CVA defaults and their compound variants", () => {
  expect(
    contrast(
      lines(
        "<button className={button()}>Default</button>",
        "<button className={button({ intent: undefined })}>Default</button>",
        '<button className={button({ intent: "danger" })}>Delete</button>',
      ),
      STYLES,
      `import { cva } from "class-variance-authority";
const button = cva("text-white", {
  variants: { intent: { safe: "bg-black", danger: "bg-red-500", unused: "" } },
  defaultVariants: { intent: "safe" },
  compoundVariants: [{ intent: "unused", class: "bg-blue-500" }],
});`,
    ),
  ).toStrictEqual([
    "text-white on bg-red-500 measures 3.82:1, under the 4.5:1 that text needs. bg-red-600 measures 4.76:1.",
  ]);
});

test("respects inline type sizes and classes behind literal conditions", () => {
  expect(
    contrast(
      lines(
        '<p style={{ fontSize: 32 }} className="text-white bg-blue-500">Large</p>',
        '<div style={{ fontSize: 32 }}><p className="text-white bg-blue-500">Large</p></div>',
        '<p className={cn("text-white", false && "bg-red-500")}>Quiet</p>',
        '<p className={true ? "text-white bg-black" : "text-white bg-blue-500"}>Quiet</p>',
      ),
    ),
  ).toStrictEqual([]);
});

test("decodes JSX entities in class strings under both linters", () => {
  expect(
    contrast('<p className="text-white&#32;bg-red-500">Delete</p>'),
  ).toHaveLength(1);
});

test("leaves hidden text, dead children and children with their own inline paint", () => {
  expect(
    contrast(
      lines(
        '<p className="hidden text-white bg-red-500">Hidden</p>',
        '<p hidden className="text-white bg-red-500">Hidden</p>',
        '<p className="text-white bg-red-500">{false && "Hidden"}</p>',
        '<p className="text-white bg-red-500"><span style={{color:"black"}}>Visible</span></p>',
        '<p className="text-white bg-red-500"><span className="text-3xl">Large</span></p>',
        '<p className={cn("text-white", title && (!title && "bg-red-500"))}>Never</p>',
      ),
    ),
  ).toStrictEqual([]);
});

test("does not follow a cycle in stylesheet utilities", () => {
  expect(
    contrast(
      '<p className="loop bg-red-500 text-white">Save</p>',
      STYLES + ".loop { @apply other; } .other { @apply loop; }",
    ),
  ).toStrictEqual([]);
});

test("keeps small inherited text and responsive content in scope", () => {
  expect(
    contrast(
      lines(
        '<p className="text-white bg-red-500"><span className="text-sm">Small</span></p>',
        '<p className="hidden sm:flex text-white bg-red-500"><span className="font-medium">Visible</span></p>',
      ),
    ),
  ).toHaveLength(2);
});

test("uses signed APCA contrast for the same colors in both polarities in strict", () => {
  const result = runLint(
    rule,
    {
      "src/app/globals.css": STYLES,
      [path]: page(
        lines(
          '<button className="bg-sky-400 font-semibold text-white">Continue</button>',
          '<button className="bg-green-500 font-semibold text-white">Complete</button>',
          '<span className="select-none bg-sky-400 font-semibold text-white">Connect Wallet</span>',
          '<button className="bg-[#008fff] text-sm font-semibold text-white">Buy Now</button>',
          '<button className="bg-red-500 text-sm font-medium text-white">Delete</button>',
          '<p className="bg-[#008fff] text-black">Read more</p>',
          '<p className="bg-white text-[#008fff]">Read more</p>',
          '<p className="bg-sky-400 text-white">Read more</p>',
          '<p className="bg-white text-black/20">Read more</p>',
          '<p className="bg-white text-white">Read more</p>',
        ),
      ),
    },
    { strict: true },
  );
  expect(result[path]).toStrictEqual([
    expect.stringContaining("text-black on bg-[#008fff] measures 44.56 Lc"),
    "text-white on bg-sky-400 measures -46.90 Lc, under Outtrue’s APCA warning threshold of 55 Lc in magnitude. bg-sky-500 measures a magnitude of 57.04 Lc.",
    expect.stringContaining("text-black/20 on bg-white measures 27.29 Lc"),
    expect.stringContaining("text-white on bg-white measures 0.00 Lc"),
  ]);
});

test("applies the APCA label floor only to readable control sizes and short copy", () => {
  const result = runLint(
    rule,
    {
      "src/app/globals.css": STYLES,
      [path]: page(
        lines(
          '<button className="bg-sky-400 text-sm text-white">Save</button>',
          '<button className="bg-sky-400 text-sm font-medium text-white">Save</button>',
          '<Button className="bg-sky-400 text-white">Save</Button>',
          '<UnstyledButton className="bg-sky-400 text-white">Save</UnstyledButton>',
          '<m.button className="bg-sky-400 text-white">Save</m.button>',
          '<label className="bg-sky-400 text-white">This label contains a complete paragraph of instructions for readers.</label>',
          '<p className="bg-sky-400 text-white text-2xl">Title</p>',
          '<p className="bg-[#008fff] text-black text-2xl font-bold">Title</p>',
          '<p className="bg-[#008fff] text-black text-2xl">Title</p>',
          '<p className="bg-white text-black/20 text-4xl">Title</p>',
        ),
      ),
    },
    { level: "APCA", strict: true },
  );
  expect(result[path]).toStrictEqual([
    expect.stringContaining("55 Lc in magnitude"),
    expect.stringContaining("55 Lc in magnitude"),
    expect.stringContaining("45 Lc in magnitude"),
    expect.stringContaining("30 Lc in magnitude"),
  ]);
});

test("keeps opposite APCA polarities distinct when both themes fail", () => {
  const result = runLint(
    rule,
    {
      "src/app/globals.css":
        STYLES +
        `
    :root { --ink: #fff; --paper: #aaa; }
    .dark { --ink: #aaa; --paper: #fff; }
    @theme inline { --color-ink: var(--ink); --color-paper: var(--paper); }`,
      [path]: page('<p className="bg-paper text-ink">Copy</p>'),
    },
    { strict: true },
  );
  expect(result[path]).toStrictEqual([
    expect.stringMatching(
      /measures -[\d.]+ Lc in the light theme and [\d.]+ Lc in the dark theme/,
    ),
  ]);
});

test("important hidden classes hide own and inherited text until a display variant reveals it", () => {
  const messages = contrast(
    lines(
      '<p className="text-gray-300 bg-white hidden!">A</p>',
      '<p className="text-gray-300 bg-white !hidden">B</p>',
      '<p className="text-gray-300 bg-white"><span className="hidden!">C</span></p>',
      '<p className="text-gray-300 bg-white"><span className="!hidden">D</span></p>',
      '<p className="text-gray-300 bg-white"><span className="hidden sm:flex">E</span></p>',
      '<p className="text-gray-300 bg-white sm:hidden">F</p>',
    ),
  );
  expect(messages).toHaveLength(2);
  expect(messages?.[0]).toContain("1.47:1");
});
test("an alpha change is a text color change between themes", () => {
  const messages = contrast(
    '<p className="text-ink bg-paper">Save</p>',
    STYLES +
      ":root {--ink:#000; --paper:#fff;} .dark {--ink:#0003; --paper:#eee;} @theme inline {--color-ink:var(--ink); --color-paper:var(--paper);}",
  );
  expect(messages?.[0]).toContain("1.60:1");
  expect(messages?.[0]).not.toContain("does not");
});
test("warns only below 30 Lc by default, keeping light labels on accent colors", () => {
  const files = {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<p className="bg-white text-black/20">Difficult to read</p>',
        '<p className="bg-sky-400 text-white">Read the guide</p>',
        '<button className="bg-sky-400 text-sm text-white">Subscribe</button>',
        '<button className="bg-[#efefef] text-white">Continue</button>',
        '<button className="bg-white text-white">Buy</button>',
      ),
    ),
  };
  const result = runLint(rule, files);
  expect(result[path]).toStrictEqual([
    expect.stringContaining(
      "27.29 Lc, under Outtrue’s APCA warning threshold of 30 Lc",
    ),
    expect.stringContaining("Keep text-white and use a darker background."),
    expect.stringContaining("Keep text-white and use a darker background."),
  ]);
});

test("in strict, treats a short link styled as a button the same as the button", () => {
  const classes =
    "inline-flex h-10 items-center rounded-full bg-sky-400 px-4 text-sm font-medium text-white";
  const files = {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        `<button className="${classes}">Subscribe</button>`,
        `<a href="/subscribe" className="${classes}">Subscribe</a>`,
        `<Link href="/subscribe" className="${classes}">Subscribe</Link>`,
        '<button className="bg-sky-300 bg-linear-to-b from-sky-400 to-sky-600 font-medium text-white">Subscribe</button>',
        '<a href="/guide" className="bg-sky-400 text-white">Read the guide</a>',
        `<a href="/guide" className="${classes}">Read the complete guide to building interfaces</a>`,
      ),
    ),
  };
  expect(runLint(rule, files, { strict: true })[path]).toStrictEqual([
    expect.stringContaining("55 Lc in magnitude. bg-sky-500"),
    expect.stringContaining("55 Lc in magnitude. bg-sky-500"),
  ]);
});

test("measures each interaction against resting colors without combining separate states", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black hover:bg-black focus:text-white">Save</button>',
        '<button className="bg-black text-white focus-visible:bg-white">Edit</button>',
        '<button className="bg-white text-black active:bg-white active:text-gray-100">Cancel</button>',
        '<a className={cn("bg-white text-black", title && "hover:text-white")}>{title}</a>',
        '<button className="bg-black text-white hover:bg-white hover:text-black">Done</button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("text-black on hover:bg-black measures 0.00 Lc"),
    expect.stringContaining("focus:text-white on bg-white measures 0.00 Lc"),
    expect.stringContaining(
      "text-white on focus-visible:bg-white measures 0.00 Lc",
    ),
    expect.stringContaining("active:text-gray-100 on active:bg-white"),
    expect.stringContaining("hover:text-white on bg-white"),
  ]);
});

test("resolves dark interaction overrides and respects limited appearances", () => {
  const files = {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black dark:bg-black dark:text-white dark:hover:bg-white">Save</button>',
        '<button className="bg-black text-white hover:dark:text-black">Close</button>',
        '<button className="bg-white text-black hover:text-gray-900 dark:text-white dark:bg-black">Done</button>',
      ),
    ),
  };
  expect(runLint(rule, files)[path]).toStrictEqual([
    expect.stringContaining(
      "dark:text-white on dark:hover:bg-white measures 0.00 Lc in the dark theme",
    ),
    expect.stringContaining(
      "hover:dark:text-black on bg-black measures 0.00 Lc in the dark theme",
    ),
  ]);
  expect(runLint(rule, files, { appearances: ["light"] })[path]).toStrictEqual(
    [],
  );
});

test("leaves ambiguous, hidden, disabled and borderline interactions alone, even in strict APCA", () => {
  const result = runLint(
    rule,
    {
      "src/app/globals.css": STYLES,
      [path]: page(
        lines(
          ...[
            "hover:bg-sky-400",
            "hover:bg-white hover:hidden",
            "hover:bg-white hover:bg-linear-to-b",
            "hover:bg-white/50",
            "hover:bg-white hover:opacity-0",
            "hover:bg-white hover:text-black",
            "hover:bg-white md:hover:text-black",
            "hover:bg-white hover:bg-black",
            "group-hover:bg-white",
            "hover:bg-white!",
          ].map(
            (state) =>
              `<button className="bg-black text-white ${state}">Continue</button>`,
          ),
          '<button className="bg-black text-white hover:bg-white" disabled>Close</button>',
          '<button className="group bg-black text-white hover:bg-white"><span className="group-hover:text-black">Done</span></button>',
          '<button className="bg-black text-white hover:bg-white" {...props}>Send</button>',
        ),
      ),
    },
    { strict: true },
  );
  expect(result[path]).toStrictEqual([]);
});

test("keeps explicit WCAG thresholds for state changes and reports a failing resting pair just once", () => {
  const files = {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-black text-white hover:bg-red-500">Submit</button>',
        '<button className="bg-white text-white hover:bg-gray-50">Send</button>',
      ),
    ),
  };
  expect(runLint(rule, files, { level: "AA" })[path]).toStrictEqual([
    expect.stringContaining(
      "text-white on hover:bg-red-500 measures 3.82:1, under the 4.5:1",
    ),
    expect.stringContaining("text-white on bg-white measures 1.00:1"),
  ]);
  expect(
    runLint(rule, files, { level: "AAA", strict: true })[path]?.[0],
  ).toContain("under the 7:1");
});
test("a nested hover color does not hide a failure at rest", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-white"><span className="hover:text-black">Read</span></button>',
        '<button className="bg-black text-white hover:bg-white"><span className="hover:text-black">Edit</span></button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("text-white on bg-white measures 0.00 Lc"),
  ]);
});

test("does not replace white text with a theme token that turns dark", () => {
  const result = runLint(rule, {
    "src/app/globals.css":
      STYLES +
      `
    :root { --ink: #fff; --paper: #000; }
    .dark { --ink: #111; --paper: #eee; }
    @theme inline { --color-ink: var(--ink); --color-paper: var(--paper); }`,
    [path]: page('<button className="bg-paper text-white">Subscribe</button>'),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("Keep text-white and use a darker background."),
  ]);
});
