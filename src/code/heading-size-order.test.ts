import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/heading-size-order";

const component = (...lines: string[]) =>
  `export function Fixture(props: { items: string[]; open: boolean; busy: boolean; className?: string }) {\n  return (\n${lines.map((line) => `    ${line}`).join("\n")}\n  );\n}\n`;

const message = (
  [lower, lowerSize, lowerPx]: [number, string, number],
  [upper, upperSize, upperPx, line]: [number, string, number, number],
) =>
  `<h${lower}> at ${lowerSize} (${lowerPx}px) is larger than the <h${upper}> on line ${line} at ${upperSize} (${upperPx}px), but an <h${lower}> ranks below an <h${upper}>. Swap the two levels, or size the <h${upper}> at ${lowerSize.split("/")[0]} or up.`;

test("reports a heading larger than a higher-level heading beside it", () => {
  const result = lint(rule, {
    "src/created.tsx": component(
      "<div>",
      '  <h3 className="text-lg font-medium">API Key Created</h3>',
      '  <div className="flex flex-col gap-1">',
      '    <h2 className="text-sm font-medium">API key</h2>',
      "  </div>",
      "</div>",
    ),
    "src/list.tsx": component(
      "<section>",
      '  <h2 className="text-sm">Recent</h2>',
      '  {props.items.map((item) => <h3 key={item} className="text-lg/7">{item}</h3>)}',
      "</section>",
    ),
    "src/modal.tsx": component(
      "<Modal>",
      '  <h3 className="text-[20px]">Token created</h3>',
      '  {props.open && <h2 className="text-sm">Token</h2>}',
      "</Modal>",
    ),
    "src/settings.tsx": component(
      "<article>",
      '  <h1 className="text-xl">Settings</h1>',
      '  <h2 className="text-2xl font-semibold">Profile</h2>',
      "</article>",
    ),
  });

  expect(result).toStrictEqual({
    "src/created.tsx": [message([3, "text-lg", 18], [2, "text-sm", 14, 6])],
    "src/list.tsx": [message([3, "text-lg/7", 18], [2, "text-sm", 14, 4])],
    "src/modal.tsx": [message([3, "text-[20px]", 20], [2, "text-sm", 14, 5])],
    "src/settings.tsx": [message([2, "text-2xl", 24], [1, "text-xl", 20, 4])],
  });
});

test("leaves overlines, hidden headings and headings that never render together", () => {
  const result = lint(rule, {
    "src/overlines.tsx": component(
      "<section>",
      '  <h2 className="text-sm uppercase tracking-wider">Pricing</h2>',
      '  <h2 className="text-xs tracking-widest text-neutral-500">Features</h2>',
      '  <h2 className="font-mono text-xs">01</h2>',
      '  <h2 className="sr-only">Hidden</h2>',
      '  <h2 className="hidden md:block md:text-xs">Desktop</h2>',
      '  <h3 className="text-4xl">Simple plans</h3>',
      "</section>",
    ),
    "src/states.tsx": component(
      "<div>",
      '  {props.open ? <h2 className="text-sm">Closed</h2> : <h3 className="text-xl">Open</h3>}',
      '  {props.open && <h4 className="text-sm">Open</h4>}',
      '  {props.busy && <h5 className="text-xl">Busy</h5>}',
      "</div>",
    ),
    "src/tabs.tsx": component(
      "<Tabs",
      "  items={[",
      '    { label: "General", content: <div><h2 className="text-sm">General</h2></div> },',
      '    { label: "Members", content: <div><h3 className="text-lg">Members</h3></div> },',
      "  ]}",
      "/>",
    ),
    "src/steps.tsx": component(
      "<div>",
      '  {{ one: <h2 className="text-sm">One</h2>, two: <h3 className="text-lg">Two</h3> }[props.open ? "one" : "two"]}',
      "</div>",
    ),
    "src/eyebrow.tsx": component(
      "<div>",
      '  <h2 className="text-base/7 font-semibold text-indigo-600">Pricing</h2>',
      "  {/* The title */}",
      '  <p className="mt-2 text-5xl font-semibold">Pricing that grows with you</p>',
      '  <h3 className="text-lg/8 font-semibold">Hobby</h3>',
      "</div>",
    ),
  });

  expect(result).toStrictEqual({
    "src/eyebrow.tsx": [],
    "src/overlines.tsx": [],
    "src/states.tsx": [],
    "src/steps.tsx": [],
    "src/tabs.tsx": [],
  });
});

test("compares headings inside a dialog, a panel or a region only with each other", () => {
  const result = lint(rule, {
    "src/page.tsx": component(
      "<div>",
      '  <h2 className="text-sm">Danger zone</h2>',
      "  <Dialog>",
      "    <DialogContent>",
      '      <h3 className="text-lg">Delete project?</h3>',
      "    </DialogContent>",
      "  </Dialog>",
      "  <Dialog.Popup>",
      '    <h3 className="text-lg">Rename project</h3>',
      "  </Dialog.Popup>",
      "  <Tabs.Panel>",
      '    <h3 className="text-lg">Usage</h3>',
      "  </Tabs.Panel>",
      '  <div role="dialog">',
      '    <h3 className="text-lg">Invite</h3>',
      "  </div>",
      "  <footer>",
      '    <h3 className="text-lg">Company</h3>',
      "  </footer>",
      "  <PreviewCard.Popup>",
      '    <h3 className="text-lg">Preview</h3>',
      "  </PreviewCard.Popup>",
      "  <DialogPanel>",
      '    <h3 className="text-lg">Headless</h3>',
      "  </DialogPanel>",
      "  <aside>",
      '    <h4 className="text-xl">Related</h4>',
      "  </aside>",
      "</div>",
    ),
  });

  expect(result["src/page.tsx"]).toHaveLength(0);
});

test("leaves sizes that descend, unknown sizes and headings in different trees", () => {
  const result = lint(rule, {
    "src/page.tsx": [
      component(
        "<div>",
        '  <h2 className="text-2xl md:text-sm">Big on mobile</h2>',
        '  <h3 className="text-lg">Smaller</h3>',
        '  <h3 className="text-lg font-normal">Same size</h3>',
        '  <h4 className="text-lg">Same size</h4>',
        "  <h2 className={props.className}>Unknown</h2>",
        '  <h2 className="text-title">Theme size</h2>',
        '  <h2 className="text-sm" style={{ fontSize: 32 }}>Styled</h2>',
        '  <h2 className="text-sm"><span className="text-3xl">Sized inside</span></h2>',
        '  <h2 className="text-[clamp(1rem,4vw,3rem)]">Fluid</h2>',
        '  <h2 className={props.open ? "text-sm" : "text-2xl"}>Either</h2>',
        '  <h3 className="text-xl">Known</h3>',
        "</div>",
      ),
      'export function Card() {\n  return <h4 className="text-3xl">Card</h4>;\n}\n',
      'export function List() {\n  return <h2 className="text-sm">List</h2>;\n}\n',
    ].join("\n"),
  });

  expect(result["src/page.tsx"]).toHaveLength(0);
});

test("reads heading sizes from the theme", () => {
  const result = lint(
    rule,
    {
      "src/styles/theme.css":
        "@theme {\n  --text-13: 13px;\n  --text-title: 1.5rem;\n}\n\n.theme-scaled {\n  --text-lg: 1rem;\n  --text-xl: 1.1rem;\n}\n",
      "src/page.tsx": component(
        "<section>",
        '  <h2 className="text-13">Label</h2>',
        '  <h3 className="text-title">Title</h3>',
        "</section>",
      ),
      "src/scoped.tsx": component(
        "<section>",
        '  <h3 className="text-lg">Section</h3>',
        '  <h4 className="text-xl">Subsection</h4>',
        "</section>",
      ),
    },
    { theme: ["src/styles/theme.css"] },
  );

  expect(result).toStrictEqual({
    "src/page.tsx": [message([3, "text-title", 24], [2, "text-13", 13, 4])],
    "src/scoped.tsx": [message([4, "text-xl", 20], [3, "text-lg", 18, 4])],
    "src/styles/theme.css": [],
  });
});
