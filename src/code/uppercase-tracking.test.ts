import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/uppercase-tracking";

const page = (body: string) =>
  `import { cn } from "@/lib/utils";\n\nexport default function Fixture(props: { className?: string; label: string; name: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (px: number, size: string) =>
  `uppercase on ${px}px text (${size}) keeps the letter spacing drawn for lowercase, so the capitals crowd. Add tracking-wider (0.05em).`;

test("reports small uppercase text with no letter spacing", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<span className="text-xs font-medium uppercase text-neutral-500">Calories/day</span>',
        '<div className="text-[0.65rem] uppercase">Desktop</div>',
        '<th className="text-sm/5 uppercase">Status</th>',
        '<span className={cn("text-xs uppercase", props.label && "font-medium")}>{props.label}</span>',
        '<div className="text-xs uppercase">Or</div>',
        '<div className="text-xs uppercase"><span className="font-semibold">Or</span></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message(12, "text-xs"),
    message(10.4, "text-[0.65rem]"),
    message(14, "text-sm/5"),
    message(12, "text-xs"),
    message(12, "text-xs"),
    message(12, "text-xs"),
  ]);
});

test("leaves letter spacing set on the element, a parent or a child, and monospaced text", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<span className="text-xs uppercase tracking-wide">Beta</span>',
        '<span className="text-xs uppercase md:tracking-wider">Beta</span>',
        '<span className="text-xs uppercase [letter-spacing:0.08em]">Arbitrary</span>',
        '<div className="[letter-spacing:0.1em]"><span className="text-xs uppercase">Inherited</span></div>',
        '<span className="text-xs uppercase [font-family:var(--font-mono)]">Arbitrary family</span>',
        '<div className="tracking-widest"><span className="text-xs uppercase">Inherited</span></div>',
        '<span className="font-mono text-xs uppercase">Identifier</span>',
        '<div className="font-berkeley-mono"><span className="text-xs uppercase">Inherited</span></div>',
        '<span className="text-xs uppercase" style={{ letterSpacing: "0.1em" }}>Styled</span>',
        '<div style={props.style}><span className="text-xs uppercase">Unknown style</span></div>',
        '<div className="text-xs uppercase"><span className="normal-case">Mixed</span> case</div>',
        '<div className="text-xs uppercase"><span className="tracking-wider">Spaced</span></div>',
        '<div className="text-xs uppercase"><code className="font-mono">id_123</code></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves large text, single characters and what it cannot read", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<h2 className="text-lg uppercase">Large</h2>',
        '<span className="text-xs md:uppercase">Breakpoint</span>',
        '<span className="sr-only text-xs uppercase">Hidden</span>',
        '<kbd className="text-xs uppercase">K</kbd>',
        '<span className="text-xs uppercase">42</span>',
        '<span className="text-xs uppercase">关于我们</span>',
        '<span className="text-xs uppercase">{props.name.charAt(0)}</span>',
        '<span className="text-xs uppercase">{props.name[0]}</span>',
        '<span className="text-xs uppercase">{props.name?.[0]}</span>',
        '<span className="text-xs uppercase">{props.name?.charAt(0)}</span>',
        '<span className="text-xs uppercase">{props.name[0]!}</span>',
        '<input className="text-xs uppercase" />',
        '<div className="text-xs uppercase"><svg aria-hidden="true" /> 42</div>',
        '<span className={cn("text-xs uppercase", props.className)}>{props.label}</span>',
        '<div className={props.className}><span className="text-xs uppercase">Unknown parent</span></div>',
        '<span className="text-xs text-sm uppercase">Two sizes</span>',
        '<span className="text-caption uppercase">Theme size</span>',
        '<Badge className="text-xs uppercase">New</Badge>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("takes the largest size from its option and reads sizes from the theme", () => {
  const result = lint(
    rule,
    {
      "src/app/globals.css":
        "@theme {\n  --text-11: 11px;\n}\n\n.theme-scaled {\n  @media (min-width: 1024px) {\n    --text-base: 0.7rem;\n  }\n}\n",
      [path]: page(
        [
          '<span className="text-sm uppercase">Fourteen</span>',
          '<span className="text-11 uppercase">Eleven</span>',
          '<span className="text-base uppercase">Scoped</span>',
        ].join("\n      "),
      ),
    },
    { maximum: 12 },
  );

  expect(result[path]).toStrictEqual([message(11, "text-11")]);
});

test("leaves a theme size that sets its own letter spacing", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      "@theme {\n  --text-label: 0.75rem;\n  --text-label--letter-spacing: 0.05em;\n  --text-xs--letter-spacing: 0.04em;\n}\n",
    [path]: page(
      [
        '<span className="text-label uppercase">Label</span>',
        '<span className="text-xs/4 uppercase">Extra small</span>',
        '<span className="text-sm uppercase">Small</span>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([message(14, "text-sm")]);
});

test("leaves mutually exclusive classes and inline overrides", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<span className={props.label ? "uppercase" : "text-xs"}>Either</span>',
        '<span className="text-xs uppercase" style={{ fontSize: 24 }}>Large</span>',
        '<span className="text-xs uppercase" style={{ textTransform: "none" }}>Mixed case</span>',
        '<span className={cn("uppercase", "text-xs")}>Both</span>',
      ].join("\n      "),
    ),
  });
  expect(result[path]).toStrictEqual([message(12, "text-xs")]);
});

test("uses the root percentage and leaves unresolved rem sizes alone", () => {
  const body = page(
    '<span className="uppercase text-sm">Label</span><span className="uppercase text-[0.75rem]">Menu</span><span className="uppercase text-[12px]">Fixed</span>',
  );
  for (const css of [
    ":root { font-size: 125% }",
    "html { font-size: var(--user-size) }",
    "html { font-size: 16px } @media (min-width: 40rem) { html { font-size: 20px } }",
    "@media (max-width: 40rem) { html { font-size: 12px } }",
  ]) {
    const result = lint(rule, {
      "src/app/globals.css": `@import "tailwindcss"; ${css}`,
      [path]: body,
    });
    expect(result[path]).toStrictEqual([message(12, "text-[12px]")]);
  }
});
