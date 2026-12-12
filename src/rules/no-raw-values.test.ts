import { compile } from "tailwindcss";
import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

test("reports hardcoded lengths and colors", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="w-[200px] bg-[#ff0000] p-4" style={{ color: "#fff" }} />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "w-50 on the spacing scale",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "bg-[#ff0000] hardcodes a color",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "#fff is a hardcoded color",
  );
});

test("accepts scale steps, tokens and variables", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="w-50 bg-red-500 text-[length:var(--size)]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves color text in attributes that hold content", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <input\n      aria-label="oklch(0.7 0.1 250)"\n      defaultValue="#ff0000"\n      placeholder="oklch(0.7 0.1 250)"\n    />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a color inside a longer value and names w-px", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="w-[1px] shadow-[0_1px_2px_rgba(0,0,0,0.1)] [color:#fff] bg-[url(#dots)] [--gap:0.5rem] [perspective:1000px]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("1px is w-px");
});

test("accepts arbitrary values that are not a fixed length or color", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="top-[50%] max-w-[65ch] w-[calc(100%-2rem)] translate-x-[-50%] grid-cols-[1fr_2fr] aspect-[16/9] rotate-[3deg] duration-[250ms] leading-[1.4] tracking-[-0.01em] has-[>svg]:px-3 data-[state=open]:flex" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves hashes that are not colors", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture({ color }: { color: string }) {\n  return (\n    <a href="#top" id="#1" style={{ backgroundColor: color, width: "50%" }}>\n      <img alt="#fff" src="/logo.svg#mark" />\n    </a>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads classes inside cva and constants", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'import { cva } from "class-variance-authority";\n\nconst WIDTHS = { sm: "w-24", lg: "w-[320px]" };\n\nconst variants = cva("inline-flex", {\n  variants: { size: { sm: "h-8", lg: "h-[44px]" } },\n});\n\nexport default function Fixture() {\n  return <div className={WIDTHS.lg}>{variants()}</div>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("reads a number sign as text unless the attribute paints", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <svg data-issue="#120" id="#4821">\n      <rect fill="#120" />\n      <rect data-tone="#1a2b3c" />\n    </svg>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("leaves an anchor or an id spelled with hex letters", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <nav id="#cafe">\n      <a href="#feed">Feed</a>\n      <Link to="#decade" />\n      <use xlink:href="#bad" />\n      <label htmlFor="#add" aria-controls="#bed" />\n    </nav>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("fixes a length that is a step on the spacing scale", () => {
  expect(
    fixed(
      "no-raw-values",
      'export default function Fixture() {\n  return <div className="md:p-[16px] -mt-[2px] text-[13px] bg-[#fff]" />;\n}\n',
    ),
  ).toContain('className="md:p-4 -mt-0.5 text-[13px] bg-[#fff]"');
});

test("leaves a negative length for a person to rewrite", () => {
  const code =
    'export default function Fixture() {\n  return <div className="mt-[-16px]" />;\n}\n';

  expect(fixed("no-raw-values", code)).toBe(code);

  expect(
    lint("no-raw-values", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([
    "mt-[-16px] hardcodes a length. Use a step from the scale, or add a token to the theme.",
  ]);
});

test("fixes the utility and leaves an arbitrary variant alone", () => {
  expect(
    fixed(
      "no-raw-values",
      'export default function Fixture() {\n  return (\n    <div className="min-[320px]:w-[320px] max-[600px]:max-w-[600px]" />\n  );\n}\n',
    ),
  ).toContain('className="min-[320px]:w-80 max-[600px]:max-w-150"');
});

test("fixes the classes cva is given and leaves a variant key alone", () => {
  expect(
    fixed(
      "no-raw-values",
      'import { cva } from "cva";\n\nconst variants = cva("p-[4px]", {\n  variants: { spacing: { "p-[4px]": "m-[8px]" } },\n});\n\nexport default function Fixture() {\n  return <div className={variants({ spacing: "p-[4px]" })} />;\n}\n',
    ),
  ).toContain('cva("p-1", {\n  variants: { spacing: { "p-[4px]": "m-2" } },');
});

test("reports a constant other code can read and leaves it for a person to rewrite", () => {
  const code =
    'const SIZES = { small: "p-[8px]" };\n\nexport default function Fixture({ size }: { size: "small" }) {\n  return <div className={SIZES[size]} data-size={SIZES.small} />;\n}\n';

  expect(fixed("no-raw-values", code)).toBe(code);

  expect(
    lint("no-raw-values", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toHaveLength(1);
});

test("leaves a reference, a target or metadata spelled with hex letters", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <form action="#add" aria-flowto="#cab" aria-errormessage="#bad" aria-details="#fed">\n      <meta content="#fff" itemID="#bed" itemRef="#ace" />\n      <video poster="#bad" />\n      <td headers="#ace" />\n      <button formAction="#add" />\n    </form>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("still reports a color on an attribute that paints", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <svg fill="#fff" color="#abc">\n      <stop stopColor="#123" />\n    </svg>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);
});

test("leaves a number sign in a URL, in quoted text or in content", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      "export default function Fixture() {\n  return (\n    <div className=\"bg-[url(/sprite.svg#fed)] bg-[url('#fed')] after:content-['#bad'] [content:'#bad']\" />\n  );\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("still reports a color beside other values", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="text-[#fff] shadow-[0_0_0_1px_#fff]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("names the width step for a ring, border or outline", () => {
  const code =
    'export default function Fixture() {\n  return (\n    <div className="focus-visible:ring-[3px] border-b-[2px] -outline-offset-[2px] ring-[0.5px] border-[0.125rem]" />\n  );\n}\n';

  expect(
    lint("no-raw-values", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([
    "focus-visible:ring-[3px] hardcodes a length. 3px is focus-visible:ring-3.",
    "border-b-[2px] hardcodes a length. 2px is border-b-2.",
    "-outline-offset-[2px] hardcodes a length. 2px is -outline-offset-2.",
    "ring-[0.5px] hardcodes a length. Use a step from the scale, or add a token to the theme.",
    "border-[0.125rem] hardcodes a length. Use a step from the scale, or add a token to the theme.",
  ]);

  expect(fixed("no-raw-values", code)).toContain(
    'className="focus-visible:ring-3 border-b-2 -outline-offset-2 ring-[0.5px] border-[0.125rem]"',
  );
});

test("reports a shared constant once, however many sites use it", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'import { cn } from "@/lib/cn";\n\nconst gap = "mt-[13px]";\n\nexport default function Fixture() {\n  return (\n    <section>\n      <a className={cn(gap, gap)} />\n      <b className={gap} />\n    </section>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("leaves a color function that reads a variable", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <svg fill="hsl(var(--background))">\n      <circle stroke="rgb(var(--ring) / 0.5)" style={{ color: "oklch(var(--l) 0.1 250)" }} />\n    </svg>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves the colors of a mask or clip path, which only set coverage", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <svg fill="none" stroke="currentColor">\n      <mask id="fade" style={{ maskType: "alpha" }}>\n        <linearGradient id="ramp">\n          <stop stopColor="#fff" />\n        </linearGradient>\n        <ellipse fill="#D9D9D9" />\n      </mask>\n      <clipPath id="clip">\n        <path fill="#fff" />\n      </clipPath>\n      <rect fill="#2062af" mask="url(#fade)" />\n    </svg>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "#2062af is a hardcoded color. Use a color token: a class, currentColor or a CSS variable.",
  ]);
});

test("leaves the colors of a CSS mask, which only set coverage", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="[mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)] mask-[linear-gradient(to_bottom,#000,transparent)] mask-b-from-[#000] [mask:radial-gradient(#0006,transparent)] bg-[linear-gradient(#000,#fff)]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "bg-[linear-gradient(#000,#fff)] hardcodes a color. Use a color token, or add one to the theme.",
  ]);
});

test("skips a file rendered outside the theme, such as an Open Graph image or an email", () => {
  const image =
    'import { ImageResponse } from "next/og";\n\nexport function GET() {\n  return new ImageResponse(<div style={{ color: "#202020", width: "1200px" }} />);\n}\n';
  const email =
    'import { Section, Text } from "@react-email/components";\n\nexport default function Email() {\n  return (\n    <Section className="max-w-[600px] text-[#636363]">\n      <Text style={{ color: "#a3a3a3" }}>Welcome</Text>\n    </Section>\n  );\n}\n';

  expect(
    lint("no-raw-values", {
      "src/app/og/route.tsx": image,
      "src/emails/welcome.tsx": email,
    }),
  ).toStrictEqual({ "src/app/og/route.tsx": [], "src/emails/welcome.tsx": [] });

  expect(
    lint("no-raw-values", { "src/emails/welcome.tsx": email }, { exempt: [] })[
      "src/emails/welcome.tsx"
    ],
  ).toHaveLength(3);
});

test("skips a test or a story, which may render without the stylesheet", () => {
  const result = lint("no-raw-values", {
    "src/components/list.test.tsx":
      'export function Harness() {\n  return <div className="w-[200px]" style={{ background: "#fafafa" }} />;\n}\n',
    "src/components/card.stories.tsx":
      'export function Tinted() {\n  return <div className="bg-[#ff0000]" />;\n}\n',
  });

  expect(result).toStrictEqual({
    "src/components/card.stories.tsx": [],
    "src/components/list.test.tsx": [],
  });
});

const TAILWIND_4 = JSON.stringify({
  devDependencies: { tailwindcss: "^4.2.0" },
});

const page = (classes: string) =>
  `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

test("names the fraction or viewport step for an exact percentage or a full dynamic viewport", () => {
  const code = page(
    "top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%] max-w-[60%] md:!w-[100%] -top-[25%] translate-[-50%] min-h-[100dvh] size-[100svh] inset-s-[20%]! basis-[80.0%]",
  );

  expect(
    lint("no-raw-values", {
      "package.json": TAILWIND_4,
      "src/app/page.tsx": code,
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "top-[50%] hardcodes a length. 50% is top-1/2.",
    "left-[50%] hardcodes a length. 50% is left-1/2.",
    "translate-x-[-50%] hardcodes a length. -50% is -translate-x-1/2.",
    "translate-y-[-50%] hardcodes a length. -50% is -translate-y-1/2.",
    "max-w-[60%] hardcodes a length. 60% is max-w-3/5.",
    "md:!w-[100%] hardcodes a length. 100% is md:!w-full.",
    "-top-[25%] hardcodes a length. 25% is -top-1/4.",
    "translate-[-50%] hardcodes a length. -50% is -translate-1/2.",
    "min-h-[100dvh] hardcodes a length. 100dvh is min-h-dvh.",
    "size-[100svh] hardcodes a length. 100svh is size-svh.",
    "inset-s-[20%]! hardcodes a length. 20% is inset-s-1/5!.",
    "basis-[80.0%] hardcodes a length. 80.0% is basis-4/5.",
  ]);

  expect(
    fixed("no-raw-values", code, undefined, { "package.json": TAILWIND_4 }),
  ).toContain(
    'className="top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 max-w-3/5 md:!w-full -top-1/4 -translate-1/2 min-h-dvh size-svh inset-s-1/5! basis-4/5"',
  );
});

test("leaves a percentage with no named step and the lengths other rules own", () => {
  const result = lint("no-raw-values", {
    "package.json": TAILWIND_4,
    "src/app/page.tsx": page(
      "top-[5%] right-[3%] w-[46%] inset-[13%] size-[200%] w-[33.33%] h-[0%] rounded-[50%] scale-[50%] from-[50%] text-[50%] w-[calc(50%-1rem)] h-[100vh] w-[100vw] min-w-[100dvw] -translate-x-[-50%] w-[-50%] -w-[50%] w-[50%]/50",
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("names only the steps Tailwind 3 has", () => {
  const code = page(
    "w-[80%] max-w-[80%] top-[20%] min-w-[100%] h-[100dvh] translate-[50%] top-[50%] size-[50%]",
  );
  const result = (version: string) =>
    lint("no-raw-values", {
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: version },
      }),
      "src/app/page.tsx": code,
    })["src/app/page.tsx"];

  expect(result("3.3.5")).toStrictEqual([
    "w-[80%] hardcodes a length. 80% is w-4/5.",
    "min-w-[100%] hardcodes a length. 100% is min-w-full.",
    "top-[50%] hardcodes a length. 50% is top-1/2.",
  ]);

  expect(result("^3.4.1")).toStrictEqual([
    "w-[80%] hardcodes a length. 80% is w-4/5.",
    "min-w-[100%] hardcodes a length. 100% is min-w-full.",
    "h-[100dvh] hardcodes a length. 100dvh is h-dvh.",
    "top-[50%] hardcodes a length. 50% is top-1/2.",
    "size-[50%] hardcodes a length. 50% is size-1/2.",
  ]);
});

test("names the logical steps only from Tailwind 4.2, which adds them", () => {
  const code = page(
    "inset-s-[20%] -inset-be-[50%] inline-[50%] max-block-[100%] block-[100dvh] w-[50%]",
  );
  const result = (version: string) =>
    lint("no-raw-values", {
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: version },
      }),
      "src/app/page.tsx": code,
    })["src/app/page.tsx"];

  expect(result("4.1.18")).toStrictEqual([
    "w-[50%] hardcodes a length. 50% is w-1/2.",
  ]);

  expect(result("^4.2.0")).toStrictEqual([
    "inset-s-[20%] hardcodes a length. 20% is inset-s-1/5.",
    "-inset-be-[50%] hardcodes a length. 50% is -inset-be-1/2.",
    "inline-[50%] hardcodes a length. 50% is inline-1/2.",
    "max-block-[100%] hardcodes a length. 100% is max-block-full.",
    "block-[100dvh] hardcodes a length. 100dvh is block-dvh.",
    "w-[50%] hardcodes a length. 50% is w-1/2.",
  ]);
});

test("leaves a percentage when the Tailwind version is unknown", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx": page("w-[50%] h-[100dvh] w-[16px]"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "w-[16px] hardcodes a length. 16px is w-4 on the spacing scale.",
  ]);
});

test("only fixes lengths whose generated spacing matches the root and theme", async () => {
  const code =
    'export const Pad = <div className="p-[16px] w-[20px] gap-[1rem]" />;';
  const css = "html { font-size: 20px; }";
  const output = fixed("no-raw-values", code, undefined, {
    "src/app/globals.css": '@import "tailwindcss";' + css,
  });
  expect(output).toContain('className="p-[16px] w-4 gap-4"');
  const compiler = await compile(
    css + " @theme { --spacing: 0.25rem; } @tailwind utilities;",
  );
  const generated = compiler.build(output.split('"')[1]?.split(" ") ?? []);
  expect(generated).toContain("padding: 16px");
  expect(generated).toContain("width: calc(var(--spacing) * 4)");
  expect(generated).toContain("gap: calc(var(--spacing) * 4)");
  const sheet = "src/custom.css";
  const rewrite = (theme: string) =>
    fixed("no-raw-values", code, { theme: [sheet] }, { [sheet]: css + theme });
  expect(rewrite("@theme { --spacing: 8px; }")).toContain(
    'className="p-2 w-2.5 gap-2.5"',
  );
  expect(rewrite(".compact { --spacing: 8px; }")).toBe(code);
  expect(
    rewrite("@media (min-width: 40rem) { html { font-size: 16px; } }"),
  ).toBe(code);
});
