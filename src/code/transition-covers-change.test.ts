import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/transition-covers-change";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const manifest = (version: string) =>
  JSON.stringify({ devDependencies: { tailwindcss: version } });

const tailwind4 = { "package.json": manifest("^4.1.0") };

test("reports a transform list that misses its own property", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<div className="transition-[transform,opacity] hover:scale-105" />',
        '<div className="transition-[transform] group-hover:-translate-x-0.5" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-[transform,opacity] does not cover hover:scale-105, since Tailwind 4 writes scale as its own property and not as a transform, so the change is instant. Write transition-[scale,opacity].",
    "transition-[transform] does not cover group-hover:-translate-x-0.5, since Tailwind 4 writes translate as its own property and not as a transform, so the change is instant. Write transition-[translate], or transition-transform, which covers both.",
  ]);
});

test("names every property the list misses in one report", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<div className={cn("lg:transition-[opacity,transform]", props.className && "lg:translate-y-4 lg:scale-90 lg:opacity-0")} />',
        '<div className="transition-[transform] hover:scale-105 hover:skew-x-3" />',
        '<div className="transition-[transform,opacity] hover:[transform:translateY(-2px)] hover:scale-105" />',
        '<div className="transition-[transform] active:scale-95" style={{ transform: `rotate(${props.className?.length}deg)` }} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "lg:transition-[opacity,transform] does not cover lg:scale-90 or lg:translate-y-4, since Tailwind 4 writes scale and translate as their own properties and not as a transform, so the change is instant. Write lg:transition-[opacity,scale,translate].",
    "transition-[transform] does not cover hover:scale-105, since Tailwind 4 writes scale as its own property and not as a transform, so the change is instant. Write transition-[transform,scale], or transition-transform, which covers both.",
    "transition-[transform,opacity] does not cover hover:scale-105, since Tailwind 4 writes scale as its own property and not as a transform, so the change is instant. Write transition-[transform,scale,opacity].",
    "transition-[transform] does not cover active:scale-95, since Tailwind 4 writes scale as its own property and not as a transform, so the change is instant. Write transition-[transform,scale], or transition-transform, which covers both.",
  ]);
});

test("leaves a list that covers the change", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<div className="transition-transform hover:scale-105" />',
        '<div className="transition-[scale] hover:scale-105" />',
        '<div className="transition-[transform] hover:skew-x-3 hover:rotate-x-12" />',
        '<div className="transition-[transform] scale-95" />',
        '<div className="transition-[transform,scale] active:scale-95" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the installed version when the declared one is not a number", () => {
  const result = lint(rule, {
    "node_modules/tailwindcss/package.json": JSON.stringify({
      version: "4.1.11",
    }),
    "package.json": manifest("catalog:"),
    "src/app/page.tsx": page(
      '<div className="transition-[transform] active:scale-95" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("leaves Tailwind 3, which writes scale-* as a transform", () => {
  const code = page(
    '<button type="button" className="transition-[transform,background-color] hover:bg-gray-100 active:scale-95" />',
  );

  expect(
    lint(rule, {
      "package.json": manifest("^3.4.4"),
      "src/app/page.tsx": code,
    })["src/app/page.tsx"],
  ).toHaveLength(0);

  expect(
    lint(rule, {
      "node_modules/tailwindcss/package.json": JSON.stringify({
        version: "3.4.17",
      }),
      "package.json": manifest("catalog:"),
      "src/app/page.tsx": code,
    })["src/app/page.tsx"],
  ).toHaveLength(0);
});

test("leaves a project whose Tailwind version it cannot find", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div className="transition-[transform,opacity] hover:scale-105" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
