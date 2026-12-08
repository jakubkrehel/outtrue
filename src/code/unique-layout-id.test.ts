import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/unique-layout-id";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports one layoutId on every item of a map", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '{tabs.map((tab) => (<button key={tab}><m.span layoutId="underline" /></button>))}',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'layoutId="underline" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or write an id per item: layoutId={`underline-${id}`}.',
  ]);
});

test("leaves an element rendered for one item or with its own id", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '{tabs.map((tab) => tab === active && <m.span key={tab} layoutId="underline" />)}',
        '{tabs.map((tab) => (tab === active ? <m.span key={tab} layoutId="underline" /> : null))}',
        "{tabs.map((tab) => <m.span key={tab} layoutId={`underline-${tab}`} />)}",
        '<m.span layoutId="underline" />',
        '{tabs.map((tab) => (<LayoutGroup id={tab} key={tab}><m.span layoutId="underline" /></LayoutGroup>))}',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
