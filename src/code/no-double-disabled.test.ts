import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-double-disabled";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const repeated = (tag: string) =>
  `disabled already tells assistive technology the <${tag}> is unavailable, so aria-disabled repeats it. Remove aria-disabled, or, to keep the <${tag}> focusable, remove disabled and block its pointer, keyboard and form behavior in code.`;

test("reports disabled and aria-disabled with one value", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button disabled aria-disabled="true" />',
        "<button disabled={props.className} aria-disabled={props.className} />",
        '<input type="checkbox" disabled={true} aria-disabled="true" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    repeated("button"),
    repeated("button"),
    repeated("input"),
  ]);
});

test("reads aria-disabled written to drop the attribute when off", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<button disabled={props.className} aria-disabled={props.className || undefined} />",
        '<button disabled={props.className} aria-disabled={props.className ? "true" : undefined} />',
        "<select disabled={props.className} aria-disabled={props.className ? true : false} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    repeated("button"),
    repeated("button"),
    repeated("select"),
  ]);
});

test("reports a Motion control", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.button disabled aria-disabled="true" />',
        "<motion.input disabled={props.className} aria-disabled={props.className} />",
        '<motion.div disabled aria-disabled="true" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    repeated("m.button"),
    repeated("motion.input"),
  ]);
});

test("asks only to remove aria-disabled on a fieldset", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page('<fieldset disabled aria-disabled="true" />'),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "disabled already tells assistive technology the <fieldset> is unavailable, so aria-disabled repeats it. Remove aria-disabled.",
  ]);
});

test("leaves one of the two, different values and components", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<button aria-disabled={props.className} />",
        "<button disabled={false} aria-disabled={false} />",
        "<button disabled={locked} aria-disabled={busy} />",
        '<Button disabled aria-disabled="true" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves values that set neither state", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button disabled="false" aria-disabled="false" />',
        "<button disabled={undefined} aria-disabled={undefined} />",
        "<button disabled={null} aria-disabled={null} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("only trusts disabled states written after the last spread", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<button disabled={busy} {...props} aria-disabled={busy} />",
        "<button aria-disabled={busy} {...props} disabled={busy} />",
        "<button disabled={busy} aria-disabled={busy} {...props} />",
        "<button {...props} disabled={busy} aria-disabled={busy} />",
      ].join("\n"),
    ),
  });
  expect(result["src/app/page.tsx"]).toStrictEqual([repeated("button")]);
});
