import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-successfully";

const page = (body: string) =>
  `export default function Fixture({ name }: { name: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const actions = (...lines: string[]) =>
  [
    'import { toast } from "sonner";',
    "",
    "export function save(count: number, update: () => Promise<void>) {",
    ...lines.map((line) => `  ${line}`),
    "}",
    "",
  ].join("\n");

const said = (fix: string) =>
  `"successfully" adds nothing to a message that already says what happened. ${fix}`;

test("reports successfully in toasts and copy", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'toast.success("Folder created successfully!");',
      "toast.promise(update(), {",
      '  success: "Successfully updated your name",',
      '  error: "Name not saved",',
      "});",
      "toast.success(`Successfully deleted ${count} links`);",
    ),
    "src/app/page.tsx": page(
      [
        "<AlertTitle>Account updated successfully</AlertTitle>",
        "<Text>The password for your account has been successfully changed. If you didn’t change it, write to us and we will lock the account.</Text>",
        '<Button title="Saved successfully">Save</Button>',
      ].join("\n      "),
    ),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [
      said('Write "Folder created!".'),
      said('Write "Updated your name".'),
      said('Write "Deleted ${count} links".'),
    ],
    "src/app/page.tsx": [
      said('Write "Account updated".'),
      said(
        'Write "The password for your account has been successfully changed." as "The password for your account has been changed.".',
      ),
      said('Write "Saved".'),
    ],
  });
});

test("asks to delete the word from part of a sentence", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>Updated {name} successfully.</p>",
        "<p>Your password was changed <b>successfully</b>.</p>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    said("Delete it."),
    said("Delete it."),
  ]);
});

test("leaves strings that are not copy, other words and dynamic text", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'console.log("Database truncated successfully");',
      "const successfullyUploaded = count > 0;",
      "toast.success(String(successfullyUploaded));",
      'throw new Error("Migration did not complete successfully");',
    ),
    "src/app/api/route.ts": [
      'import { NextResponse } from "next/server";',
      "",
      "export function DELETE() {",
      '  return NextResponse.json({ message: "Link deleted successfully" });',
      "}",
      "",
    ].join("\n"),
    "src/app/page.tsx": page(
      [
        "<pre>✓ Compiled successfully in 4.2s</pre>",
        "<p>Payment successful</p>",
        "<p>The upload ended unsuccessfully.</p>",
        "<p>{name}</p>",
      ].join("\n      "),
    ),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [],
    "src/app/api/route.ts": [],
    "src/app/page.tsx": [],
  });
});

test("reads text with an entity the same in both linters and leaves it unfixed", () => {
  const code = page("<p>Your password&apos;s been changed successfully</p>");

  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([said(`Write "Your password's been changed".`)]);
  expect(fixed(rule, code)).toBe(code);
});

test("deletes the word", () => {
  expect(
    fixed(
      rule,
      page(
        [
          "<p>Folder created successfully!</p>",
          "<p>\n        Successfully created workspace!\n      </p>",
          '<Button title="Done. Successfully saved">Save</Button>',
          "<p>Updated {name} successfully.</p>",
          "<p>{name} successfully deleted</p>",
          "<p>Your password was changed <b>successfully</b>.</p>",
          "<p>Successfully!</p>",
        ].join("\n      "),
      ),
    ),
  ).toBe(
    page(
      [
        "<p>Folder created!</p>",
        "<p>\n        Created workspace!\n      </p>",
        '<Button title="Done. Saved">Save</Button>',
        "<p>Updated {name}.</p>",
        "<p>{name} deleted</p>",
        "<p>Your password was changed <b>successfully</b>.</p>",
        "<p>Successfully!</p>",
      ].join("\n      "),
    ),
  );
});

test("keeps the capital and the spacing when the word opens the text after an icon", () => {
  expect(
    fixed(
      rule,
      page(
        [
          "<p><CheckIcon /> Successfully saved</p>",
          "<p>\n        <CheckIcon />\n        Successfully saved\n      </p>",
          "<p>\n        {name}\n        successfully deleted\n      </p>",
        ].join("\n      "),
      ),
    ),
  ).toBe(
    page(
      [
        "<p><CheckIcon /> Saved</p>",
        "<p>\n        <CheckIcon />\n        Saved\n      </p>",
        "<p>\n        {name}\n        deleted\n      </p>",
      ].join("\n      "),
    ),
  );
});

test("deletes the word from a toast and keeps the template's values", () => {
  expect(
    fixed(
      rule,
      actions(
        'toast.success("Folder created successfully!");',
        "toast.success(`Successfully deleted ${count} links`);",
        "toast.success(`Deleted ${count} links successfully`);",
      ),
    ),
  ).toBe(
    actions(
      'toast.success("Folder created!");',
      "toast.success(`Deleted ${count} links`);",
      "toast.success(`Deleted ${count} links`);",
    ),
  );
});

test("reports in the same column under both linters after a character such as …", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'toast("Saving…"); toast.success("Saved successfully");',
    ),
  });

  expect(result["src/app/actions.ts"]).toHaveLength(1);
});
