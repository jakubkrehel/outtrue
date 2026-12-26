import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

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

test("reads the label on the element a button renders", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { HomeIcon } from "@/icons";\nimport Link from "next/link";\n\nexport default function Fixture({ link }) {\n  return (\n    <div>\n      <Button render={<a aria-label="Home" href="/" />}>\n        <HomeIcon />\n      </Button>\n      <Button render={<Link {...link} />}>\n        <HomeIcon />\n      </Button>\n      <Button render={<a href="/" />}>\n        <HomeIcon />\n      </Button>\n      <Button nativeButton={false} render={<span />}>\n        <HomeIcon />\n      </Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Button> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.",
    "<Button> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.",
  ]);
});

test("accepts a label prop written in camelCase", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { SearchIcon } from "@/icons";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button ariaLabel="Search notes">\n        <SearchIcon />\n      </Button>\n      <Button ariaLabel="">\n        <SearchIcon />\n      </Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Button> holds only an icon and its ariaLabel is empty, so a screen reader has nothing to announce. Write the action in the ariaLabel.",
  ]);
});

test("accepts an icon that names the button itself", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { RotateCcw } from "lucide-react";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button>\n        <RotateCcw aria-label="Restart" />\n      </Button>\n      <Button>\n        <svg viewBox="0 0 16 16">\n          <title>Close</title>\n          <path d="M0 0l16 16" />\n        </svg>\n      </Button>\n      <Button>\n        <RotateCcw aria-hidden />\n      </Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

const HEAD =
  'import { Button } from "@/design-system/components/button";\nimport { DownloadIcon, IconPlus, SettingsIcon } from "@/icons";\n\n';

function page(body: string) {
  return `${HEAD}export default function Fixture({ cn, label, labelClasses, open }) {\n  return (\n    <div>\n${body}    </div>\n  );\n}\n`;
}

const TAILWIND = {
  "package.json": JSON.stringify({
    devDependencies: { tailwindcss: "^4.1.0" },
  }),
};

test("reports a button whose text is hidden at the smallest breakpoint", () => {
  const result = lint("icon-button-label", {
    ...TAILWIND,
    "src/app/page.tsx": page(
      '      <Button size="sm" variant="outline">\n        <IconPlus />\n        <span className="hidden lg:inline">Add Section</span>\n      </Button>\n      <Button size="sm">\n        <DownloadIcon />\n        <span className="max-sm:hidden">Export</span>\n      </Button>\n      <Button variant="ghost">\n        <SettingsIcon />\n        <span className="hidden md:block">Settings</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden min-[900px]:inline">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden sm:inline-flex lg:inline">Add</span>\n        <span className="size-2 rounded-full bg-red-500" />\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className={cn("hidden", "lg:inline")}>{label}</span>\n      </Button>\n      <Button>\n        <DownloadIcon />\n        <span className="max-md:hidden md:inline-flex">Export</span>\n      </Button>\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Button> has no accessible name below lg, since hidden removes its text from screen readers too. Write max-lg:sr-only in place of hidden.",
    "<Button> has no accessible name below sm, since max-sm:hidden removes its text from screen readers too. Write max-sm:sr-only in place of max-sm:hidden.",
    "<Button> has no accessible name below md, since hidden removes its text from screen readers too. Write max-md:sr-only in place of hidden.",
    "<Button> has no accessible name, since hidden removes its text from screen readers too. Write sr-only in place of hidden.",
    "<Button> has no accessible name below 900px, since hidden removes its text from screen readers too. Write max-[900px]:sr-only in place of hidden.",
    "<Button> has no accessible name below sm, since hidden removes its text from screen readers too. Write max-sm:sr-only in place of hidden.",
    "<Button> has no accessible name below lg, since hidden removes its text from screen readers too. Write max-lg:sr-only in place of hidden.",
    "<Button> has no accessible name below md, since max-md:hidden removes its text from screen readers too. Write max-md:sr-only in place of max-md:hidden.",
  ]);
});

test("leaves a button that keeps a name at every width or whose text it can't read", () => {
  const result = lint("icon-button-label", {
    ...TAILWIND,
    "src/app/page.tsx": page(
      '      <Button>\n        <IconPlus />\n        <span className="hidden lg:inline">Add Section</span>\n        <span className="lg:hidden">Add</span>\n      </Button>\n      <Button aria-label="Add section">\n        <IconPlus />\n        <span className="hidden lg:inline">Add Section</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="max-lg:sr-only">Add Section</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className={labelClasses}>Add Section</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        {label}\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden lg:inline">Add</span> section\n      </Button>\n      <Button>\n        <span className="hidden lg:inline">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden group-hover:inline">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden flex lg:inline">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className={cn("hidden lg:inline", open && "font-bold")}>Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="md:hidden">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden lg:inline">Add</span>\n        <Badge>3</Badge>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden lg:inline">Add</span>\n        <span className="sr-only">Add a section</span>\n      </Button>\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text hidden below a breakpoint on Tailwind before 3.2, which has no max-* variants, or on a version it can't read", () => {
  const files = {
    "src/app/page.tsx": page(
      '      <Button>\n        <IconPlus />\n        <span className="hidden lg:inline">Add Section</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden">Close</span>\n      </Button>\n',
    ),
  };

  expect(
    lint("icon-button-label", {
      ...files,
      "package.json": JSON.stringify({
        devDependencies: { tailwindcss: "^3.1.0" },
      }),
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "<Button> has no accessible name, since hidden removes its text from screen readers too. Write sr-only in place of hidden.",
  ]);

  expect(lint("icon-button-label", files)["src/app/page.tsx"]).toStrictEqual([
    "<Button> has no accessible name, since hidden removes its text from screen readers too. Write sr-only in place of hidden.",
  ]);

  expect(
    lint("icon-button-label", {
      ...files,
      "package.json": JSON.stringify({
        devDependencies: { tailwindcss: "^3.4.17" },
      }),
    })["src/app/page.tsx"],
  ).toHaveLength(2);
});

test("swaps the hiding class for sr-only", () => {
  expect(
    fixed(
      "icon-button-label",
      page(
        '      <Button>\n        <IconPlus />\n        <span className="ms-1 hidden lg:inline">Add Section</span>\n      </Button>\n      <Button>\n        <DownloadIcon />\n        <span className={cn("font-medium", "max-sm:hidden")}>Export</span>\n      </Button>\n',
      ),
      undefined,
      TAILWIND,
    ),
  ).toBe(
    page(
      '      <Button>\n        <IconPlus />\n        <span className="ms-1 max-lg:sr-only lg:inline">Add Section</span>\n      </Button>\n      <Button>\n        <DownloadIcon />\n        <span className={cn("font-medium", "max-sm:sr-only")}>Export</span>\n      </Button>\n',
    ),
  );
});

test("leaves a button that is itself hidden wherever its text is", () => {
  const result = lint("icon-button-label", {
    ...TAILWIND,
    "src/app/page.tsx": page(
      '      <Button className="hidden lg:flex">\n        <IconPlus />\n        <span className="hidden lg:inline">Add</span>\n      </Button>\n      <nav className="hidden xl:flex">\n        <Button>\n          <IconPlus />\n          <span className="hidden lg:inline">Add</span>\n        </Button>\n      </nav>\n      <div className="max-md:hidden">\n        <Button>\n          <IconPlus />\n          <span className="max-md:hidden">Add</span>\n        </Button>\n      </div>\n      <div className="hidden md:flex">\n        <Button>\n          <IconPlus />\n          <span className="hidden lg:inline">Add</span>\n        </Button>\n      </div>\n      <Button className="hidden lg:flex">\n        <IconPlus />\n        <span className="hidden">Add</span>\n      </Button>\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Button> has no accessible name below lg, since hidden removes its text from screen readers too. Write max-lg:sr-only in place of hidden.",
    "<Button> has no accessible name, since hidden removes its text from screen readers too. Write sr-only in place of hidden.",
  ]);
});

test("leaves text that another display class may show inside its max-* range", () => {
  const result = lint("icon-button-label", {
    ...TAILWIND,
    "src/app/page.tsx": page(
      '      <Button>\n        <IconPlus />\n        <span className="max-md:hidden max-sm:inline">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="max-lg:hidden md:inline">Add</span>\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="max-md:hidden group-hover:inline">Add</span>\n      </Button>\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a non-breaking space the same in both linters", () => {
  const result = lint("icon-button-label", {
    ...TAILWIND,
    "src/app/page.tsx": page(
      '      <Button>\n        <IconPlus />\n        &nbsp;\n      </Button>\n      <Button>\n        <IconPlus />\n        <span className="hidden lg:inline">&nbsp;</span>\n      </Button>\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Button> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.",
  ]);
});

test("reads an aria-label written as an entity for a space as empty in both linters", () => {
  const result = lint("icon-button-label", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button aria-label="&nbsp;"><svg aria-hidden="true" /></Button>\n      <Button aria-label="&#32;"><svg aria-hidden="true" /></Button>\n      <Button aria-label="Add&nbsp;row"><svg aria-hidden="true" /></Button>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.[0]).toContain("its aria-label is empty");
});

test("reports empty SVG titles and leaves dynamic names alone", () => {
  const path = "src/app/page.tsx";
  expect(
    lint("icon-button-label", {
      [path]: `export const actions = <>
    <Button><svg><title /></svg></Button>
    <Button><svg><title>   </title></svg></Button>
    <Button><svg><title>{""}</title></svg></Button>
    <Button><svg><title>Save</title></svg></Button>
    <Button><svg><title>{label}</title></svg></Button>
    <Button><svg><title children={label} /></svg></Button>
  </>`,
    })[path],
  ).toHaveLength(3);
});
