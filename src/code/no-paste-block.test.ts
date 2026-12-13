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

test("leaves a box whose paste is read by its wrapper or a capture handler", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div onPaste={(event) => fill(event.clipboardData.getData("text"))}>',
        "  {digits.map((digit, index) => (",
        '    <input key={index} value={digit} autoComplete="one-time-code" onPaste={(event) => event.preventDefault()} />',
        "  ))}",
        "</div>",
        '<input onPasteCapture={(event) => fill(event.clipboardData.getData("text"))} onPaste={(event) => event.preventDefault()} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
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

test("leaves a file that reads the paste through a listener of its own", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { useEffect, useRef } from "react";',
      "",
      "export default function Code(props: { fill: (code: string) => void }) {",
      "  const box = useRef<HTMLInputElement>(null);",
      "  useEffect(() => {",
      "    const read = (event: ClipboardEvent) =>",
      '      props.fill(event.clipboardData?.getData("text") ?? "");',
      '    document.addEventListener("paste", read);',
      '    return () => document.removeEventListener("paste", read);',
      "  }, [props]);",
      "  return <input ref={box} onPaste={(event) => event.preventDefault()} />;",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("only checks a paste handler after the last spread", () => {
  const result = lint(rule, {
    "src/page.tsx": page(`
    <input onPaste={e=>e.preventDefault()} {...{onPaste:undefined}} />
    <input {...props} onPaste={e=>e.preventDefault()} />
  `),
  });
  expect(result["src/page.tsx"]).toHaveLength(1);
});
