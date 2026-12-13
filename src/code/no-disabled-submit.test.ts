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
        '<button type="submit" disabled={form.invalid} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "disabled={!isValid} keeps the submit button off until the form is valid. Leave it enabled and show the errors on submit.",
    "!form.formState.isValid in disabled keeps the submit button off until the form is valid. Remove !form.formState.isValid from disabled and show the errors on submit.",
    "disabled={form.invalid} keeps the submit button off until the form is valid. Leave it enabled and show the errors on submit.",
  ]);
});

test("names only the check that waits for validity in a longer condition", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Button type="submit" text="Start testing" disabled={',
        "  !isDirty ||",
        "  !isValid ||",
        "  // the test can end at most six weeks out",
        "  Boolean(completedAt && weeksUntil(completedAt) > 6)",
        "} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "!isValid in disabled keeps the submit button off until the form is valid. Remove !isValid from disabled and show the errors on submit.",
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

test("leaves a destructive confirmation, which may wait for its one requirement", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Button type="submit" variant="destructive" disabled={!form.formState.isValid}>Delete project</Button>',
        '<Button type="submit" color="danger" disabled={!isValid}>Supprimer le projet</Button>',
        '<Button type="submit" intent="danger" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" tone="critical" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" color="error" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" colorScheme="red" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" colorPalette="red" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" variant="negative" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" kind="danger" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" appearance="danger" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" severity="danger" disabled={!isValid}>Delete</Button>',
        '<Button type="submit" danger disabled={!isValid}>Delete</Button>',
        '<Button type="submit" variant={props.className ? "destructive" : "outline"} disabled={!isValid}>Delete</Button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a save button that waits for a change, since nothing is invalid", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Button type="submit" text="Save changes" disabled={!isDirty} />',
        '<Button type="submit" text="Save changes" disabled={!form.formState.isDirty || isUpdating} />',
        '<button type="submit" disabled={form.pristine}>Save</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a submit button whose appearance is not destructive", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Button type="submit" variant="primary" color="neutral" disabled={!isValid}>Save</Button>',
        '<Button type="submit" danger={false} tone="success" disabled={!isValid}>Save</Button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("only checks type and disabled when both follow the last spread", () => {
  const result = lint(rule, {
    "src/page.tsx": page(`
    <button type="submit" disabled={!isValid} {...{disabled:false}} />
    <button type="submit" {...props} disabled={!isValid} />
    <button {...props} type="submit" disabled={!isValid} />
  `),
  });
  expect(result["src/page.tsx"]).toHaveLength(1);
});
