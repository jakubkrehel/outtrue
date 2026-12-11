import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";
import { NOT_COPY } from "./copy.ts";

const rule = "outtrue/smart-punctuation";

const page = (body: string) =>
  `export default function Fixture({ address, kind, mobile, open, ready }: Record<string, string>) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const said = "This copy has keyboard punctuation. Write … for three periods.";

test("reads the messages of toast calls", () => {
  const result = lint(rule, {
    "src/app/actions.ts": [
      'import { toast } from "sonner";',
      "",
      "export function send(name: string, ok: boolean, error: Error) {",
      '  toast("Check your email...");',
      "  toast.success(`Sent the email... to ${name}`);",
      '  toast.error(ok ? "Email sent..." : "Email not sent...");',
      '  toast.error(error.message || "Couldn’t send the email...");',
      '  toast("Sent", { description: "Check your email..." });',
      '  toast({ title: "Email sent...", variant: "destructive" });',
      '  toast.promise(fetch("/send"), {',
      '    loading: "Sending email...",',
      '    success: "Email sent...",',
      '    error: "Email not sent...",',
      "  });",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/actions.ts"]).toStrictEqual(Array(10).fill(said));
});

test("leaves toast arguments that are not copy and calls that are not toasts", () => {
  const result = lint(rule, {
    "src/app/actions.ts": [
      'import { toast } from "sonner";',
      "",
      "export function send(data: { message: string; name: string }, t: (key: string) => string) {",
      "  toast.success(data.message);",
      '  toast.error(t("email.failed..."));',
      '  toast.dismiss("email...");',
      '  toast("Sent", { id: "email...", position: "bottom-right", classNames: { title: "email..." } });',
      "  toast.promise(fetch(data.name), { success: (sent: { to: string }) => `Sent the email... to ${sent.to}` });",
      '  notify("Check your email...");',
      '  console.log("email sent...");',
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/actions.ts"]).toHaveLength(0);
});

test("reads the calls listed in calls", () => {
  const result = lint(
    rule,
    {
      "src/app/actions.ts": [
        "export function send() {",
        '  notify.error("Check your email...");',
        '  toast("Check your email...");',
        "}",
        "",
      ].join("\n"),
    },
    { calls: ["notify.error"] },
  );

  expect(result["src/app/actions.ts"]).toStrictEqual([said]);
});

test("reads a string child of a fragment, a template with no value and both sides of a condition", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<>{"Your email..."}</>',
        "<p>{`Your email...`}</p>",
        '<p>{open ? "Hide email..." : "Show email..."}</p>',
        '<p>{address || "No email..."}</p>',
        '<p>{ready && "Email ready..."}</p>',
        '<input placeholder={mobile ? "Email..." : "Your email..."} />',
        "<input placeholder={`Your email...`} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual(Array(9).fill(said));
});

test("leaves a template that holds a value in JSX", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<p>{`Your ${kind} email...`}</p>",
        "<input placeholder={`Your ${kind} email...`} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text in an element named for code or set in whitespace-pre", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          '<CodeBlockContent>{"email..."}</CodeBlockContent>',
          "<Kbd>email...</Kbd>",
          "<Code.Block>email...</Code.Block>",
          '<CodeBlock title="Your email..." />',
          '<SyntaxHighlighter language="tsx">{`const label = "Your email...";`}</SyntaxHighlighter>',
          '<p className="flex whitespace-pre"><span>email...</span></p>',
          "<Terminal>email...</Terminal>",
          "<PreviewCard>Your email...</PreviewCard>",
          '<p className="whitespace-pre-wrap">Your email...</p>',
        ].join("\n      "),
      ),
    },
    { skip: [...NOT_COPY, "Terminal"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([said, said]);
});

test("reads a toast inside code the same as anywhere else", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<CodeBlock><button onClick={() => toast("Copied the email...")} type="button">Copy</button></CodeBlock>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([said]);
});

test("asks for sentence case in a toast without the uppercase class", () => {
  const result = lint("outtrue/no-typed-uppercase", {
    "src/app/actions.ts": [
      'import { toast } from "sonner";',
      "",
      "export function copy(count: number) {",
      '  toast.success("LINK COPIED");',
      "  toast(`${count} NEW ITEMS`);",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/actions.ts"]).toStrictEqual([
    `"LINK COPIED" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can't be restyled. Write "Link copied".`,
    `"NEW ITEMS" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can't be restyled. Write "New items".`,
  ]);
});
