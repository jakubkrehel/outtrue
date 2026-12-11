import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-please";

const page = (body: string) =>
  `export default function Fixture({ error }: { error: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const actions = (...lines: string[]) =>
  [
    'import { toast } from "sonner";',
    "",
    "export function send() {",
    ...lines.map((line) => `  ${line}`),
    "}",
    "",
  ].join("\n");

const said = (fix: string) =>
  `"Please" in a routine instruction is a word that does no work. ${fix}`;

test("reports Please at the start of an instruction", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'toast.error("Please select a workspace to continue");',
      'toast({ description: "Please refresh the page." });',
    ),
    "src/app/page.tsx": page(
      [
        "<p>Please enter the email you used to request the sign-in link</p>",
        "<Heading>Please confirm your email address</Heading>",
        '<Textarea placeholder="Please include all information relevant to your issue." />',
        '<p>Please verify your <a href="#">billing information</a>.</p>',
        "<p>Please review the webhook details and update the URL. Deliveries stay paused until you do.</p>",
      ].join("\n      "),
    ),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [
      said('Write "Select a workspace to continue".'),
      said('Write "Refresh the page.".'),
    ],
    "src/app/page.tsx": [
      said('Write "Enter the email you used to request the sign-in link".'),
      said('Write "Confirm your email address".'),
      said('Write "Include all information relevant to your issue.".'),
      said('Start with "Verify".'),
      said(
        'Write "Please review the webhook details and update the URL." as "Review the webhook details and update the URL.".',
      ),
    ],
  });
});

test("leaves Please after other text, a retry, Please wait, code and other words", () => {
  const result = lint(rule, {
    "src/app/actions.ts": actions(
      'toast.error("Couldn’t send the code. Please try again.");',
      'toast.error("Upload failed", { description: "Please try again." });',
      'toast({ description: "Please check your connection and try again." });',
      "toast.error(`Please sign in to ${workspace} again.`);",
      'const message = "Please enter a value";',
      "toast.error(message);",
    ),
    "src/app/page.tsx": page(
      [
        "<p>Please wait while we process your payment…</p>",
        "<p>I’m sad to see you go. Please help me make Interfaces better.</p>",
        "<code>Please run npm install</code>",
        '<p aria-label="Pleased to meet you">Hi</p>',
        "<p>{error} Please try again.</p>",
        "<p>Upload failed. <span>Please try again.</span></p>",
        '<p>\n        Please verify your <a href="#">billing information</a> and try\n        again.\n      </p>',
        '<p>{error ? "Please reload and try again." : "Saved"}</p>',
      ].join("\n      "),
    ),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [],
    "src/app/page.tsx": [],
  });
});

test("leaves the openers in allow", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          "<p>Please note that exports run overnight.</p>",
          "<p>Please wait</p>",
        ].join("\n      "),
      ),
    },
    { allow: ["note"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([said('Write "Wait".')]);
});

test("drops Please and capitalizes the next word", () => {
  expect(
    fixed(
      rule,
      page(
        [
          "<p>\n        Please enter your email\n      </p>",
          '<input placeholder="please, enter a city" />',
          '<p>Please verify your <a href="#">billing information</a>.</p>',
        ].join("\n      "),
      ),
    ),
  ).toBe(
    page(
      [
        "<p>\n        Enter your email\n      </p>",
        '<input placeholder="enter a city" />',
        '<p>Verify your <a href="#">billing information</a>.</p>',
      ].join("\n      "),
    ),
  );
  expect(
    fixed(rule, actions('toast.error("Please select a workspace");')),
  ).toBe(actions('toast.error("Select a workspace");'));
});
