import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-paste-block";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a handler that only blocks the paste", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<input onPaste={(event) => event.preventDefault()} />",
        "<input onPaste={(e) => { e.preventDefault(); e.stopPropagation(); }} />",
        "<textarea onPaste={function (e) { e.preventDefault(); }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "onPaste only calls preventDefault(), so nothing can be pasted here, which locks out password managers. Remove the handler.",
    "onPaste only calls preventDefault(), so nothing can be pasted here, which locks out password managers. Remove the handler.",
    "onPaste only calls preventDefault(), so nothing can be pasted here, which locks out password managers. Remove the handler.",
  ]);
});

test("leaves a handler that does something with the paste", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<input onPaste={(e) => { e.preventDefault(); insert(e.clipboardData.getData("text")); }} />',
        "<input onPaste={handle} />",
        "<input onPaste={() => track()} />",
        "<input onCopy={(e) => e.preventDefault()} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
