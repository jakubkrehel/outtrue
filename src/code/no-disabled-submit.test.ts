import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-disabled-submit";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a submit button that waits for a valid form", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button type="submit" disabled={!isValid} />',
        '<Button type="submit" disabled={!form.formState.isValid || isSubmitting} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "disabled={!isValid} keeps the submit button off until the form is valid, with nothing saying what is missing, and a disabled button can't be focused. Leave it enabled and show the errors on submit.",
    "disabled={!form.formState.isValid || isSubmitting} keeps the submit button off until the form is valid, with nothing saying what is missing, and a disabled button can't be focused. Leave it enabled and show the errors on submit.",
  ]);
});

test("leaves a button that is off while the request runs", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button type="submit" disabled={isSubmitting} />',
        '<button type="button" disabled={!isValid} />',
        '<button type="submit" disabled={isPending || !ready} />',
        '<button type="submit" disabled />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
