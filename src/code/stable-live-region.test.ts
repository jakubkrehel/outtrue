import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/stable-live-region";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (region: string) =>
  `This ${region} region is mounted together with its text, and a polite region is announced reliably only when its text changes after it is already on the page. Render the region always and put the condition inside it.`;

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

test("reports a Motion region rendered by a condition", () => {
  const result = lint(rule, {
    [path]: page(
      '<AnimatePresence>\n        {props.message && <m.div aria-live="polite" role="status">{props.message}</m.div>}\n      </AnimatePresence>',
    ),
  });

  expect(result[path]).toStrictEqual([message('role="status"')]);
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

test("leaves a region React keeps mounted, one inside a live region and an assertive one", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '{props.message ? <p role="status">{props.message}</p> : <p role="status">Saved</p>}',
        '<div aria-live="polite">{props.message && <p role="status">{props.message}</p>}</div>',
        '{props.message && <div role="status" aria-live="assertive">{props.message}</div>}',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports a branch whose other side is not the same region", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '{props.message ? <p role="status">{props.message}</p> : <p>Saved</p>}',
        '{props.message ? <p role="status">{props.message}</p> : <span role="status">Saved</span>}',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message('role="status"'),
    message('role="status"'),
    message('role="status"'),
  ]);
});

test("leaves a chain of branches that all render the same region", () => {
  const result = lint(rule, {
    [path]: page(
      '{props.message ? <p role="status">{props.message}</p> : props.className ? <p role="status">Saving</p> : <p role="status">Saved</p>}',
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports branches that React remounts", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '{props.message ? <m.p role="status" key="sending">Sending</m.p> : <m.p role="status" key="sent">Sent</m.p>}',
        '{props.message ? <p role="status">Saving</p> : <p role="status" key="saved">Saved</p>}',
        '{props.message && (props.className ? <p role="status">Saving</p> : <p role="status">Saved</p>)}',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message('role="status"'),
    message('role="status"'),
    message('role="status"'),
    message('role="status"'),
    message('role="status"'),
    message('role="status"'),
  ]);
});
