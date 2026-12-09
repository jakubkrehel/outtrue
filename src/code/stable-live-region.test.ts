import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/stable-live-region";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (region: string) =>
  `This ${region} region is mounted together with its text, and a screen reader announces a polite region only when the text changes inside one that is already there. Render the region always and put the condition inside it.`;

test("reports a polite region rendered by a condition", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '{props.message && <div role="status">{props.message}</div>}',
        '{props.message ? <p aria-live="polite">{props.message}</p> : null}',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message('role="status"'),
    message('aria-live="polite"'),
  ]);
});

test("leaves a region that is always there, an alert and a component", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div role="status">{props.message}</div>',
        '<div role="status">{props.message && <span>{props.message}</span>}</div>',
        '{props.message && <div role="alert">{props.message}</div>}',
        '{props.message && <div aria-live="assertive">{props.message}</div>}',
        '{props.message && <Toast role="status">{props.message}</Toast>}',
        "{props.message && <div role={props.className}>{props.message}</div>}",
        "{props.message && <div>{props.message}</div>}",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});
