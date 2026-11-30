import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports an icon-only button with no label", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nimport { IconPlus } from "icons";\nexport default function Fixture() {\n  return (\n    <>\n      <Button>\n        <IconPlus />\n      </Button>\n      <Button aria-label="Add">\n        <IconPlus />\n      </Button>\n      <Button>\n        <IconPlus />\n        Add\n      </Button>\n    </>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<Button> holds only an icon",
  );
});

test("leaves a button that assistive technology cannot reach", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { PlusIcon } from "@/icons";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button aria-hidden>\n        <PlusIcon />\n      </Button>\n      <Button aria-hidden="true">\n        <PlusIcon />\n      </Button>\n      <Button as="span">\n        <PlusIcon />\n      </Button>\n      <Button aria-hidden="false">\n        <PlusIcon />\n      </Button>\n      <Button as="a">\n        <PlusIcon />\n      </Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("reports an icon button whose aria-hidden is the boolean false", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { PlusIcon } from "@/icons";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button aria-hidden={false}>\n        <PlusIcon />\n      </Button>\n      <Button aria-hidden={true}>\n        <PlusIcon />\n      </Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("knows an icon by the library it is imported from", () => {
  const files = {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { X } from "lucide-react";\nimport { FiPlus } from "react-icons/fi";\nimport { Badge } from "@/design-system/components/badge";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button>\n        <X />\n      </Button>\n      <Button>\n        <FiPlus />\n      </Button>\n      <Button>\n        <Badge />\n      </Button>\n    </div>\n  );\n}\n',
  };

  expect(lint("icon-button-label", files)["src/app/page.tsx"]).toHaveLength(2);

  expect(
    lint("icon-button-label", files, { libraries: [] })["src/app/page.tsx"],
  ).toHaveLength(0);
});

test("reports an icon button whose label is empty", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { PlusIcon } from "@/icons";\n\nexport default function Fixture({ label }: { label: string }) {\n  return (\n    <div>\n      <Button aria-label="">\n        <PlusIcon />\n      </Button>\n      <Button aria-label="  ">\n        <PlusIcon />\n      </Button>\n      <Button aria-label={``}>\n        <PlusIcon />\n      </Button>\n      <Button aria-labelledby="">\n        <PlusIcon />\n      </Button>\n      <Button aria-label={label}>\n        <PlusIcon />\n      </Button>\n      <Button aria-label="" aria-labelledby="title">\n        <PlusIcon />\n      </Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(4);

  expect(result["src/app/page.tsx"]?.[0]).toContain("its aria-label is empty");

  expect(result["src/app/page.tsx"]?.[3]).toContain(
    "its aria-labelledby is empty",
  );
});

test("accepts a title as the label", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { PlusIcon } from "@/icons";\n\nexport default function Fixture() {\n  return (\n    <Button title="Add item">\n      <PlusIcon />\n    </Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
