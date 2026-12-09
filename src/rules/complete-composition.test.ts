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

test.each([
  ["a condition", "{open && <DialogBody />}"],
  ["a ternary", "{open ? <DialogBody /> : null}"],
  ["a call", "{renderBody()}"],
])("skips a composition whose child is %s", (_, child) => {
  const result = lint(
    "complete-composition",
    {
      "src/app/page.tsx": `import { Dialog } from "@/design-system/components/dialog";\nimport { DialogBody } from "./dialog-body";\nconst renderBody = () => <DialogBody />;\nexport default function Fixture({ open }: { open: boolean }) {\n  return <Dialog>${child}</Dialog>;\n}\n`,
    },
    { parts: { Dialog: ["DialogTitle"] } },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
