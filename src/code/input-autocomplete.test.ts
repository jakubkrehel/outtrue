import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/input-autocomplete";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

test("reports an email, password or phone field with no autoComplete", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input type="email" name="email" />',
        '<input type="password" name="password" />',
        '<input type="tel" name="phone" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    '<input type="email"> has no autoComplete, so the browser and password managers can\'t fill it. Add autoComplete="email", or autoComplete="off" when it asks for someone else\'s address.',
    '<input type="password"> has no autoComplete, so the browser and password managers can\'t fill it. Add autoComplete="current-password" to sign in, or "new-password" to set one.',
    '<input type="tel"> has no autoComplete, so the browser and password managers can\'t fill it. Add autoComplete="tel", or autoComplete="off" when it asks for someone else\'s number.',
  ]);
});

test("reports a field that is read-only or disabled only some of the time", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input type="email" readOnly={!props.message} />',
        '<input type="tel" disabled={props.message === "sending"} />',
        '<form autoComplete="on">',
        '  <input type="email" name="email" />',
        "</form>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(3);
});

test("leaves a field whose form turns autocomplete off", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<form autoComplete="off">',
        "  <label>",
        "    Invite by email",
        '    <input type="email" name="invite" />',
        "  </label>",
        "</form>",
        '<Form action="/invite" autoComplete="off">',
        '  <input type="email" name="invite" />',
        "</Form>",
        '<Form.Root autoComplete="off">',
        '  <input type="tel" name="contact" />',
        "</Form.Root>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a field that sets it, another type, spread props and a component", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input type="email" autoComplete="email" />',
        '<input type="email" autoComplete="off" />',
        '<input type="email" autocomplete="email" />',
        '<input type="text" />',
        "<input />",
        "<input type={props.className} />",
        '<input type="email" {...props} />',
        '<Input type="email" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a field nobody fills, such as a read-only copy of the saved email", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input type="email" readOnly value="ada@example.com" />',
        '<input type="email" disabled value="ada@example.com" />',
        '<input type="tel" readonly={true} value="+44 20 7946 0000" />',
        '<input type="email" name="confirm_email" hidden />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});
