import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/plain-error-copy";

const actions = (...lines: string[]) =>
  [
    'import { toast } from "sonner";',
    "",
    "export function upload(name: string, error: unknown, save: () => Promise<void>) {",
    ...lines.map((line) => `  ${line}`),
    "}",
    "",
  ].join("\n");

const page = (body: string) =>
  `export default function Fixture() {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const PLAYFUL =
  'makes light of a failure. Say what failed and the next step, such as "Unable to save. Check your connection and try again."';

const GENERIC =
  'names neither what failed nor how to recover. Say what didn\'t happen and the next step, such as "Changes not saved. Check your connection and try again."';

const shouts = (written: string, period: string) =>
  `"${written}" ends in "!", which shouts at someone who is already stuck. End it with a period: "${period}".`;

test("reports playful words, generic errors and errors that shout", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'toast.error("Failed to upload file, please try again!");',
      'toast({ type: "error", description: "Invalid credentials!" });',
      'toast.error(error instanceof Error ? error.message : "Something went wrong.");',
      'toast({ type: "error", description: "Oops, an error occurred!" });',
      'toast.promise(save(), { error: "Failed to save!" });',
      "toast.error(`Failed to delete ${name}!`);",
      'toast({ title: "Error", variant: "destructive" });',
    ),
    "src/app/page.tsx": page("<h1>Oops! We can’t find that page.</h1>"),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [
      shouts(
        "Failed to upload file, please try again!",
        "Failed to upload file, please try again.",
      ),
      shouts("Invalid credentials!", "Invalid credentials."),
      `"Something went wrong." ${GENERIC}`,
      `"Oops" ${PLAYFUL}`,
      shouts("Failed to save!", "Failed to save."),
      shouts("Failed to delete ${name}!", "Failed to delete ${name}."),
      `"Error" ${GENERIC}`,
    ],
    "src/app/page.tsx": [`"Oops" ${PLAYFUL}`],
  });
});

test("leaves other toasts, errors with a next step and strings that are not copy", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'toast.success("Link copied!");',
      'toast("Saved!", { description: "Your changes are live." });',
      'toast.error("Something went wrong", { description: "Refresh the page and try again." });',
      'toast.error("Error", { description: error instanceof Error ? error.message : name });',
      'toast.error("Couldn’t save the card. Check your connection and try again.");',
      'toast.error("Wait, what?!");',
      'console.error("oops", error);',
      'const GENERIC_ERROR = "Oops! Something went wrong.";',
      "toast.error(GENERIC_ERROR);",
      'throw new Error("Something went wrong!");',
    ),
    "src/app/page.tsx": page(
      '<ErrorScreen title="Something went wrong">Try again in a moment.</ErrorScreen>',
    ),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [],
    "src/app/page.tsx": [],
  });
});

test("leaves a generic error that offers an action or holds options it can't read", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      "const options = { duration: 5000 };",
      'toast.error("Something went wrong", { action: { label: "Try again", onClick: () => save() } });',
      'toast({ title: "Error", variant: "destructive", action: { label: "Retry", onClick: () => save() } });',
      'toast.error("Something went wrong", options);',
      'toast.error("An error occurred", { ...options });',
    ),
  });

  expect(result["src/app/actions.ts"]).toHaveLength(0);
});

test("reads the option values in errors as an error toast", () => {
  const code = actions('toast({ kind: "danger", title: "Upload failed!" });');

  expect(
    lint(rule, { "src/app/actions.ts": code })["src/app/actions.ts"],
  ).toHaveLength(0);
  expect(
    lint(rule, { "src/app/actions.ts": code }, { errors: { kind: "danger" } })[
      "src/app/actions.ts"
    ],
  ).toStrictEqual([shouts("Upload failed!", "Upload failed.")]);
});

test("ends a shouting error with a period", () => {
  expect(
    fixed(
      rule,
      actions(
        'toast.error("Failed to upload file, please try again!");',
        "toast.error(`Failed to delete ${name}!!`);",
        'toast({ type: "error", description: "Invalid credentials!" });',
      ),
    ),
  ).toBe(
    actions(
      'toast.error("Failed to upload file, please try again.");',
      "toast.error(`Failed to delete ${name}.`);",
      'toast({ type: "error", description: "Invalid credentials." });',
    ),
  );
});
