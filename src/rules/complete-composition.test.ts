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
