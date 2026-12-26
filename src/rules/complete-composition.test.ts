import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a missing required part", () => {
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx":
        'import {\n  Accordion,\n  AccordionItem,\n  AccordionPanel,\n  AccordionTrigger,\n} from "@/design-system/components/accordion";\nexport default function Fixture() {\n  return (\n    <Accordion>\n      <AccordionItem>\n        <AccordionTrigger>Billing</AccordionTrigger>\n      </AccordionItem>\n    </Accordion>\n  );\n}\n',
    },
    {
      parts: {
        Accordion: ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
      },
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<Accordion> is missing AccordionPanel",
  );
});

test("accepts a full assembly", () => {
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx":
        'import {\n  Accordion,\n  AccordionItem,\n  AccordionPanel,\n  AccordionTrigger,\n} from "@/design-system/components/accordion";\nexport default function Fixture() {\n  return (\n    <Accordion>\n      <AccordionItem>\n        <AccordionTrigger>Billing</AccordionTrigger>\n        <AccordionPanel>Invoices</AccordionPanel>\n      </AccordionItem>\n    </Accordion>\n  );\n}\n',
    },
    {
      parts: {
        Accordion: ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
      },
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

const dialog = (child: string) =>
  `import { Dialog, DialogBody } from "@/design-system/components/dialog";\nexport default function Fixture({ body, open, renderBody }) {\n  return <Dialog>${child}</Dialog>;\n}\n`;

test.each([
  ["a plain variable", "{body}"],
  ["a part behind &&", "{open && <DialogBody />}"],
  ["a part in a ternary", "{open ? <DialogBody /> : null}"],
  ["a call", "{renderBody()}"],
  ["a part behind ??", "{body ?? <DialogBody />}"],
  ["a part in an array", "{[<DialogBody />]}"],
  ["a part in an array with a hole", "{[, <DialogBody />]}"],
  ["a part in a bare fragment", "<><DialogBody /></>"],
  ["a variable in a bare fragment", "<>{body}</>"],
  ["a function given as children", "{(state) => renderBody(state)}"],
])("skips a child expression that could render a part: %s", (_, child) => {
  const result = lint(
    "complete-composition",
    { "src/app/page.tsx": dialog(child) },
    { parts: { Dialog: ["DialogTitle"] } },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test.each([
  ["a string behind &&", '{open && "hi"}'],
  ["an HTML element in a ternary", "{open ? <div>x</div> : null}"],
  ["a template literal", "{`hi`}"],
  ["undefined", "{undefined}"],
  ["NaN", "{NaN}"],
  ["Infinity", "{Infinity}"],
  ["undefined behind &&", "{open && undefined}"],
  ["undefined behind ||", '{"a" || undefined}'],
  ["a string in an array", '{["a"]}'],
  ["an array of holes", "{[, ,]}"],
  ["an HTML element in a bare fragment", "<><div /></>"],
  ["arithmetic", "{open + 1}"],
  ["a negation", "{!open}"],
])("reports a child expression that cannot render a part: %s", (_, child) => {
  const result = lint(
    "complete-composition",
    { "src/app/page.tsx": dialog(child) },
    { parts: { Dialog: ["DialogTitle"] } },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<Dialog> is missing DialogTitle",
  );
});

test("skips a component that is not imported from the primitives", () => {
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx":
        "function Accordion() {\n  return <div />;\n}\n\nexport default function Fixture() {\n  return (\n    <Accordion />\n  );\n}\n",
    },
    {
      parts: {
        Accordion: ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
      },
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("skips a composition given its children as a prop", () => {
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx":
        'import { Accordion } from "@/design-system/components/accordion";\n\nexport default function Fixture({ items }) {\n  return (\n    <div>\n      <Accordion children={items} />\n      <Accordion children="Billing" />\n    </div>\n  );\n}\n',
    },
    {
      parts: {
        Accordion: ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
      },
    },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Accordion> is missing AccordionItem, AccordionTrigger, AccordionPanel. Use every required part, as in the component's full example.",
  ]);
});

test("skips an awaited child of a server component", () => {
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx":
        'import { Dialog } from "@/design-system/components/dialog";\n\nexport default async function Fixture({ load }) {\n  return <Dialog>{await load()}</Dialog>;\n}\n',
    },
    { parts: { Dialog: ["DialogTitle"] } },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads parts imported under another name", () => {
  const parts = {
    Accordion: ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
  };
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx":
        'import {\n  Accordion,\n  AccordionItem as Item,\n  AccordionPanel as Panel,\n  AccordionTrigger as Trigger,\n} from "@/design-system/components/accordion";\n\nexport default function Fixture() {\n  return (\n    <Accordion>\n      <div>\n        <Item>\n          <Trigger>Billing</Trigger>\n          <Panel>Invoices</Panel>\n        </Item>\n      </div>\n    </Accordion>\n  );\n}\n',
      "src/app/root.tsx":
        'import {\n  Accordion as Root,\n  AccordionItem,\n} from "@/design-system/components/accordion";\n\nexport default function Fixture() {\n  return (\n    <Root>\n      <AccordionItem />\n    </Root>\n  );\n}\n',
    },
    { parts },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);

  expect(result["src/app/root.tsx"]).toStrictEqual([
    "<Root> is missing AccordionTrigger, AccordionPanel. Use every required part, as in the component's full example.",
  ]);
});

test("leaves tests and stories", () => {
  const partial =
    'import {\n  Accordion,\n  AccordionItem,\n  AccordionTrigger,\n} from "./accordion";\n\nexport const Closed = () => (\n  <Accordion>\n    <AccordionItem>\n      <AccordionTrigger>Billing</AccordionTrigger>\n    </AccordionItem>\n  </Accordion>\n);\n';
  const result = lint(
    "complete-composition",
    {
      "src/design-system/components/accordion.stories.tsx": partial,
      "src/design-system/components/accordion.test.tsx": partial,
    },
    {
      parts: {
        Accordion: ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
      },
    },
  );

  expect(
    result["src/design-system/components/accordion.stories.tsx"],
  ).toHaveLength(0);

  expect(
    result["src/design-system/components/accordion.test.tsx"],
  ).toHaveLength(0);
});

test("keeps the title of a nested dialog in its own composition", () => {
  const file = "src/page.tsx";
  const result = lint(
    "complete-composition",
    {
      [file]:
        'import { Dialog, DialogTitle } from "@/design-system/components/dialog"; const view=<Dialog><Dialog><DialogTitle>Inner</DialogTitle></Dialog></Dialog>;',
    },
    { parts: { Dialog: ["DialogTitle"] } },
  );
  expect(result[file]).toStrictEqual([
    expect.stringContaining("<Dialog> is missing DialogTitle"),
  ]);
});

test("leaves a local dialog that shadows the import", () => {
  const file = "src/page.tsx";
  expect(
    lint(
      "complete-composition",
      {
        [file]:
          'import { Dialog } from "@/design-system/components/dialog"; function Widget({Dialog}){return <Dialog/>;}',
      },
      { parts: { Dialog: ["DialogTitle"] } },
    )[file],
  ).toStrictEqual([]);
});
