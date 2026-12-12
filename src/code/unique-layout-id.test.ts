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
    'layoutId="underline" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item\'s key: layoutId={`underline-${tab}`}.',
  ]);
});

test("builds the id from the item's key, or from the item when there is none", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '{tabs.map((tab) => <Link href={tab.href} key={tab.id}><m.span layoutId="underline" /></Link>)}',
        '{rows.flatMap((row) => [<m.div layoutId="row" />])}',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'layoutId="underline" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item\'s key: layoutId={`underline-${tab.id}`}.',
    'layoutId="row" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item\'s key: layoutId={`row-${row}`}.',
  ]);
});

test("builds the id into a template key, a destructured item or a child's index", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '{tabs.map((tab) => (<button key={`tab-${tab.id}`}><m.span layoutId="underline" /></button>))}',
        '{tabs.map(({ slug, label }) => (<m.span layoutId="underline" />))}',
        '{Children.map(children, (child, index) => <m.span layoutId="underline">{child}</m.span>)}',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'layoutId="underline" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item\'s key: layoutId={`underline-tab-${tab.id}`}.',
    'layoutId="underline" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item\'s key: layoutId={`underline-${slug}`}.',
    'layoutId="underline" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item\'s key: layoutId={`underline-${index}`}.',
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

test("leaves a map that returns early for every item but one", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      `{tabs.map((tab) => {
        if (tab !== active) {
          return <button key={tab}>{tab}</button>;
        }
        return (
          <button key={tab}>
            <m.span layoutId="underline" />
            {tab}
          </button>
        );
      })}`,
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element a component decides whether to render", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '{items.map((item) => <NavItem href={item.href} indicator={<m.span layoutId="nav-indicator" />} key={item.href} />)}',
        '{plans.map((plan) => (<RadioGroup.Item key={plan.id} value={plan.id}><RadioGroup.Indicator asChild><m.span layoutId="plan-indicator" /></RadioGroup.Indicator></RadioGroup.Item>))}',
        '{options.map((option) => (<Select.Item key={option} value={option}><Select.ItemIndicator><m.span layoutId="check" /></Select.ItemIndicator></Select.Item>))}',
        '{tabs.map((tab) => (<Tabs.Content key={tab.id} value={tab.id}><m.div layoutId="tab-panel" /></Tabs.Content>))}',
        '{tabs.map((tab) => (<Tabs.Panel key={tab.id} value={tab.id}><m.div layoutId="tab-panel" /></Tabs.Panel>))}',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads namespaced names, valueless attributes and an empty file", () => {
  const result = lint(rule, {
    "src/app/empty.tsx": "",
    "src/app/page.tsx": page(
      '<svg:g xlink:href="#a">{tabs.map((tab) => <m.span key={tab} layoutId />)}</svg:g>',
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a layoutId prop unrelated to Motion", () => {
  expect(
    lint(rule, {
      "src/app/page.tsx": page(
        '{rows.map(row => <Grid key={row.id} layoutId="compact" />)}',
      ),
    })["src/app/page.tsx"],
  ).toStrictEqual([]);
});
