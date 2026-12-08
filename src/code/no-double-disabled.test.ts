import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-double-disabled";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports disabled and aria-disabled with one value", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button disabled aria-disabled="true" />',
        "<button disabled={props.className} aria-disabled={props.className} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "disabled already tells assistive technology that the <button> is off, so aria-disabled says it twice. Remove aria-disabled, or remove disabled to keep the <button> focusable.",
    "disabled already tells assistive technology that the <button> is off, so aria-disabled says it twice. Remove aria-disabled, or remove disabled to keep the <button> focusable.",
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
