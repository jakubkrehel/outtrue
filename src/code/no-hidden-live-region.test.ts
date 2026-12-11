import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-hidden-live-region";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const hiddenBy = (token: string, region: string) =>
  `${token} takes this ${region} region out of the accessibility tree, so its updates are never announced. Replace ${token} with sr-only to hide it from sight only.`;

const hiddenAttribute = (region: string) =>
  `The hidden attribute takes this ${region} region out of the accessibility tree, so its updates are never announced. Remove it and add the sr-only class to hide the region from sight only.`;

test("reports a live region that is always hidden", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="hidden">{props.className}</div>',
        '<p aria-live="polite" hidden>{props.className}</p>',
        '<div role="alert" className={cn("invisible", "text-sm")} />',
        '<p role="log" hidden={true} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    hiddenBy("hidden", 'role="status"'),
    hiddenAttribute('aria-live="polite"'),
    hiddenBy("invisible", 'role="alert"'),
    hiddenAttribute('role="log"'),
  ]);
});

test("asks to replace hidden when sr-only is already there", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div role="status" className="hidden sr-only" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    hiddenBy("hidden", 'role="status"'),
  ]);
});

test("leaves sr-only, a conditional class and other elements", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="sr-only" />',
        '<div role="status" className={cn(props.className && "hidden")} />',
        '<div role="status" className="md:hidden" />',
        '<div aria-live="off" className="hidden" />',
        '<div className="hidden" />',
        '<p aria-live="polite" hidden={!props.className} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a role whose aria-live turns it off or can't be read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" aria-live="off" className="hidden" />',
        '<div role="status" aria-live={props.className} className="hidden" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a region a style or a class may show", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="hidden" style={{ display: props.className ? "block" : undefined }} />',
        '<div role="status" hidden className="flex" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a region a variant shows again", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="hidden md:block">{props.className}</div>',
        '<p role="alert" className="hidden peer-invalid:block">Enter an email</p>',
        '<span role="status" className="invisible group-hover:visible" />',
        '<div aria-live="polite" className="hidden data-[open]:!flex" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a region a variant leaves hidden", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="hidden md:sr-only md:table-fixed" />',
        '<div role="status" className="hidden md:visible" />',
        '<div role="status" className="invisible md:block" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    hiddenBy("hidden", 'role="status"'),
    hiddenBy("hidden", 'role="status"'),
    hiddenBy("invisible", 'role="status"'),
  ]);
});
