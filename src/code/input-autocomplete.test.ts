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
    '<input type="email"> has no autoComplete, so the browser and password managers can\'t fill it. Add autoComplete="email".',
    '<input type="password"> has no autoComplete, so the browser and password managers can\'t fill it. Add autoComplete="current-password" to sign in, or "new-password" to set one.',
    '<input type="tel"> has no autoComplete, so the browser and password managers can\'t fill it. Add autoComplete="tel".',
  ]);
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
