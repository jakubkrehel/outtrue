import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";
import { NOT_COPY } from "./copy.ts";

const rule = "outtrue/copy-terms";

const terms = { "e-mail": "email" };

const page = (body: string) =>
  `export default function Fixture({ address, kind, mobile, open, ready }: Record<string, string>) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const said = (found: string) =>
  `"${found}" is written "email" in this project's copy.`;

test("reads the messages of toast calls", () => {
  const result = lint(
    rule,
    {
      "src/app/actions.ts": [
        'import { toast } from "sonner";',
        "",
        "export function send(name: string, ok: boolean, error: Error) {",
        '  toast("Check your e-mail");',
        "  toast.success(`Sent the e-mail to ${name}`);",
        '  toast.error(ok ? "E-mail sent" : "E-mail not sent");',
        '  toast.error(error.message || "Couldn’t send the e-mail");',
        '  toast("Sent", { description: "Check your e-mail" });',
        '  toast({ title: "E-mail sent", variant: "destructive" });',
        '  toast.promise(fetch("/send"), {',
        '    loading: "Sending e-mail…",',
        '    success: "E-mail sent",',
        '    error: "E-mail not sent",',
        "  });",
        "}",
        "",
      ].join("\n"),
    },
    { terms },
  );

  expect(result["src/app/actions.ts"]).toStrictEqual([
    said("e-mail"),
    said("e-mail"),
    said("E-mail"),
    said("E-mail"),
    said("e-mail"),
    said("e-mail"),
    said("E-mail"),
    said("e-mail"),
    said("E-mail"),
    said("E-mail"),
  ]);
});

test("leaves toast arguments that are not copy and calls that are not toasts", () => {
  const result = lint(
    rule,
    {
      "src/app/actions.ts": [
        'import { toast } from "sonner";',
        "",
        "export function send(data: { message: string; name: string }, t: (key: string) => string) {",
        "  toast.success(data.message);",
        '  toast.error(t("e-mail.failed"));',
        '  toast.dismiss("e-mail");',
        '  toast("Sent", { id: "e-mail", position: "bottom-right", classNames: { title: "e-mail" } });',
        "  toast.promise(fetch(data.name), { success: (sent: { to: string }) => `Sent the e-mail to ${sent.to}` });",
        '  notify("Check your e-mail");',
        '  console.log("e-mail sent");',
        "}",
        "",
      ].join("\n"),
    },
    { terms },
  );

  expect(result["src/app/actions.ts"]).toHaveLength(0);
});

test("reads the calls listed in calls", () => {
  const result = lint(
    rule,
    {
      "src/app/actions.ts": [
        "export function send() {",
        '  notify.error("Check your e-mail");',
        '  toast("Check your e-mail");',
        "}",
        "",
      ].join("\n"),
    },
    { calls: ["notify.error"], terms },
  );

  expect(result["src/app/actions.ts"]).toStrictEqual([said("e-mail")]);
});

test("reads a string child of a fragment, a template with no value and both sides of a condition", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          '<>{"Your e-mail"}</>',
          "<p>{`Your e-mail`}</p>",
          '<p>{open ? "Hide e-mail" : "Show e-mail"}</p>',
          '<p>{address || "No e-mail"}</p>',
          '<p>{ready && "E-mail ready"}</p>',
          '<input placeholder={mobile ? "E-mail" : "Your e-mail"} />',
          "<input placeholder={`Your e-mail`} />",
        ].join("\n      "),
      ),
    },
    { terms },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    said("e-mail"),
    said("e-mail"),
    said("e-mail"),
    said("e-mail"),
    said("e-mail"),
    said("E-mail"),
    said("E-mail"),
    said("e-mail"),
    said("e-mail"),
  ]);
});

test("leaves a template that holds a value in JSX", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          "<p>{`Your ${kind} e-mail`}</p>",
          "<input placeholder={`Your ${kind} e-mail`} />",
        ].join("\n      "),
      ),
    },
    { terms },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text in an element named for code or set in whitespace-pre", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          '<CodeBlockContent>{"e-mail"}</CodeBlockContent>',
          "<Kbd>e-mail</Kbd>",
          "<Code.Block>e-mail</Code.Block>",
          '<CodeBlock title="Your e-mail" />',
          '<SyntaxHighlighter language="tsx">{`const label = "Your e-mail";`}</SyntaxHighlighter>',
          '<p className="flex whitespace-pre"><span>e-mail</span></p>',
          "<Terminal>e-mail</Terminal>",
          "<PreviewCard>Your e-mail</PreviewCard>",
          '<p className="whitespace-pre-wrap">Your e-mail</p>',
        ].join("\n      "),
      ),
    },
    { skip: [...NOT_COPY, "Terminal"], terms },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    said("e-mail"),
    said("e-mail"),
  ]);
});

test("reads a toast inside code the same as anywhere else", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        '<CodeBlock><button onClick={() => toast("Copied the e-mail")} type="button">Copy</button></CodeBlock>',
      ),
    },
    { terms },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([said("e-mail")]);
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
