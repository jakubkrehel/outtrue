import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-light-small-text";

const page = (body: string) =>
  `import { cn } from "@/lib/utils";\n\nexport default function Fixture(props: { className?: string; size: "sm" | "lg"; bold: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (
  token: string,
  weight: number,
  px: number,
  size: string,
  minimum = 18,
) =>
  `${token} sets weight ${weight} on ${px}px text (${size}), and strokes that thin break up at small sizes. Write ${token.slice(0, token.lastIndexOf(":") + 1)}font-normal: text under ${minimum}px needs weight 400 or heavier.`;

test("reports a weight under 400 on text under 18px", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<kbd className="text-xs font-light">⌘K</kbd>',
        '<span className="text-sm dark:font-light">Shiny</span>',
        '<p className="text-[13px] font-extralight">Caption</p>',
        '<span className="font-thin text-[0.75rem]">Tiny</span>',
        '<p className="text-base font-[300]">Body</p>',
        '<p className="text-sm/6 md:text-2xl font-light">Responsive</p>',
        '<p className="dark:text-sm text-2xl dark:font-[350]">Dark</p>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("font-light", 300, 12, "text-xs"),
    message("dark:font-light", 300, 14, "text-sm"),
    message("font-extralight", 200, 13, "text-[13px]"),
    message("font-thin", 100, 12, "text-[0.75rem]"),
    message("font-[300]", 300, 16, "text-base"),
    message("font-light", 300, 14, "text-sm/6"),
    message("dark:font-[350]", 350, 14, "dark:text-sm"),
  ]);
});

test("reads each string on its own when the element's classes are unknown", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<kbd className={cn("hidden rounded px-2 text-xs font-light md:inline-block", props.className)}>⌘K</kbd>',
        '<p className={cn("font-light", props.className)}>{props.size}</p>',
        '<p className={cn("text-xs font-light", props.bold && "text-2xl", props.className)}>Grows</p>',
        '<p className={cn("text-xs font-light", props.bold && "font-semibold", props.className)}>Heavier</p>',
      ].join("\n      "),
    ),
    "src/components/hint.tsx":
      'import { cva } from "class-variance-authority";\n\nconst kbd = "text-xs font-light";\n\nexport const hint = cva("text-sm font-extralight", { variants: { tone: { muted: "text-neutral-500" } } });\n\nexport const label = cva("text-xs font-light", { variants: { weight: { normal: "font-normal" } }, defaultVariants: { weight: "normal" } });\n\nexport function Hint() {\n  return (\n    <div>\n      <kbd className={kbd}>K</kbd>\n      <kbd className={kbd}>J</kbd>\n    </div>\n  );\n}\n',
  });

  expect(result).toStrictEqual({
    [path]: [message("font-light", 300, 12, "text-xs")],
    "src/components/hint.tsx": [
      message("font-extralight", 200, 14, "text-sm"),
      message("font-light", 300, 12, "text-xs"),
      message("font-light", 300, 12, "text-xs"),
    ],
  });
});

test("leaves large text, unknown sizes, icon fonts and sizes that win at the weight's breakpoint", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<span className="text-2xl leading-none font-light">Aa</span>',
        '<span className="text-lg font-light">Eighteen</span>',
        '<p className="font-light text-neutral-500">Inherited size</p>',
        '<h1 className="text-sm md:text-5xl md:font-light">Light only when large</h1>',
        '<h1 className="text-sm lg:font-light md:text-5xl">Breakpoints cascade</h1>',
        '<span className="material-symbols-outlined text-sm font-light">home</span>',
        '<p className={cn("font-light", props.size === "sm" ? "text-xs" : "text-2xl")}>Tie</p>',
        '<p className={cn("text-xs", props.bold ? "font-bold" : "font-light")}>Either</p>',
        '<span className="text-xs font-normal">Normal</span>',
        '<p className="text-caption font-light">Theme size</p>',
        '<p className="text-[clamp(1rem,2vw,2rem)] font-light">Fluid</p>',
        '<p className="text-xs font-light" style={{ fontSize: 24 }}>Styled</p>',
        '<p className="text-xs font-light" style={props.style}>Unknown style</p>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("takes the minimum size from its option", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        [
          '<p className="text-2xl font-light">Display</p>',
          '<p className="text-3xl font-light">Large</p>',
        ].join("\n      "),
      ),
    },
    { minimum: 28 },
  );

  expect(result[path]).toStrictEqual([
    message("font-light", 300, 24, "text-2xl", 28),
  ]);
});

test("reads text sizes from the theme", () => {
  const result = lint(
    rule,
    {
      "src/styles/theme.css":
        "@theme {\n  --text-caption: 0.8125rem;\n  --text-caption--line-height: 1.4;\n  --text-sm: 1.25rem;\n  --text-display: min(3.75rem, 17.5vw);\n}\n\n.theme-scaled {\n  @media (min-width: 1024px) {\n    --text-lg: 1rem;\n  }\n}\n\n:root {\n  --text-label: 11px;\n}\n",
      [path]: page(
        [
          '<p className="text-caption font-light">Caption</p>',
          '<p className="text-sm font-light">Redefined</p>',
          '<p className="text-display font-light">Display</p>',
          '<p className="text-lg font-light">Scoped</p>',
          '<p className="text-label font-light">Outside the theme</p>',
        ].join("\n      "),
      ),
    },
    { theme: ["src/styles/theme.css"] },
  );

  expect(result[path]).toStrictEqual([
    message("font-light", 300, 13, "text-caption"),
  ]);
});

test("leaves a default size the theme resets and a size it writes twice", () => {
  const result = lint(
    rule,
    {
      "src/styles/theme.css":
        "@theme {\n  --text-*: initial;\n  --text-caption: 0.75rem;\n  --text-note: 0.75rem;\n}\n\n@theme {\n  --text-note: 1.25rem;\n}\n",
      [path]: page(
        [
          '<p className="text-xs font-light">Reset</p>',
          '<p className="text-note font-light">Written twice</p>',
          '<p className="text-caption font-light">Caption</p>',
        ].join("\n      "),
      ),
    },
    { theme: ["src/styles/theme.css"] },
  );

  expect(result[path]).toStrictEqual([
    message("font-light", 300, 12, "text-caption"),
  ]);
});

test("keeps mutually exclusive classes and slot props separate", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<p className={props.bold ? "font-light" : "text-sm"}>Either</p>',
        '<p className={cn(props.bold && "font-light", !props.bold && "text-sm")}>Either</p>',
        '<Badge className="text-sm font-light" iconClassName="size-4" />',
        '<Badge className="text-base" labelClassName="text-xs font-light" />',
        '<span className={cn("text-xs", "font-light")}>Both</span>',
      ].join("\n      "),
    ),
  });
  expect(result[path]).toStrictEqual([
    message("font-light", 300, 14, "text-sm"),
    message("font-light", 300, 12, "text-xs"),
    message("font-light", 300, 12, "text-xs"),
  ]);
});

test("uses the root size for default, theme and arbitrary rem sizes", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      '@import "tailwindcss"; html { font-size: 20px; } @theme { --text-label: 0.9rem; }',
    [path]: page(
      [
        '<p className="text-base font-light">Body</p>',
        '<p className="text-label font-light">Label</p>',
        '<p className="text-[1rem] font-light">Body</p>',
        '<p className="text-sm font-light">Small</p>',
        '<p className="text-[16px] font-light">Fixed</p>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    message("font-light", 300, 17.5, "text-sm"),
    message("font-light", 300, 16, "text-[16px]"),
  ]);
});
