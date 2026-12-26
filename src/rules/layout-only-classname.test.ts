import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a class that restyles a primitive", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button className="mt-2 rounded-none bg-red-500">Save</Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "rounded-none, bg-red-500 restyle the component",
  );
});

test("accepts placement classes", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button className="mt-2 w-full">Save</Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts classes the allow option lists", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button className="md:bg-red-500">Save</Button>\n  );\n}\n',
    },
    {
      allow: ["^bg-"],
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts classes that arrange children or offset the component", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button className="inline-flex -translate-x-1/2 scroll-mt-20 flex-col items-center justify-between gap-2">\n      Save\n    </Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts grid layout the same as flex", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import Card from "@/design-system/components/card";\nexport default function Fixture() {\n  return (\n    <Card className="grid aspect-square grid-cols-2 flex-wrap place-items-center gap-4" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("checks a primitive imported by a relative path", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import Card from "../design-system/components/card";\nexport default function Fixture() {\n  return (\n    <Card className="bg-red-500" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("reads the primitives folder from the shared setting", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Button } from "@/components/ui/button";\nexport default function Fixture() {\n  return (\n    <Button className="bg-red-500">Save</Button>\n  );\n}\n',
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("accepts classes that hide a primitive from sight", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <Button className="sr-only focus:not-sr-only md:hidden" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves elements and components from other folders alone", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import Link from "next/link";\nimport { Chart } from "@/components/chart";\n\nexport default function Fixture() {\n  return (\n    <div className="bg-red-500">\n      <Link className="text-sm underline" href="/" />\n      <Chart className="rounded-lg" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts classes the allowFor option lists for that component only", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Button } from "@/design-system/components/button";\nimport { Card } from "@/design-system/components/card";\nimport { Dialog } from "@/design-system/components/dialog";\nexport default function Fixture() {\n  return (\n    <Card className="p-4">\n      <Dialog.Content className="px-6 pt-10" />\n      <Button className="px-6">Save</Button>\n    </Card>\n  );\n}\n',
    },
    {
      allowFor: {
        Card: ["^p[xytrblse]?-.+$"],
        "Dialog.Content": ["^p[xytrblse]?-.+$"],
      },
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("<Button>");
});

test("matches an allow pattern against the class with its variants", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Text } from "@/design-system/components/text";\nexport default function Fixture() {\n  return (\n    <Text className="group-hover:text-primary text-secondary">Save</Text>\n  );\n}\n',
    },
    {
      allow: ["^(?:group-)?hover:text-.+$"],
    },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "text-secondary restyles the component",
  );
});

test("reads a primitive imported from the folder's index", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Button } from "@/components/ui";\nimport { Card } from "../components/ui/index";\n\nexport default function Fixture() {\n  return (\n    <Card className="mt-4">\n      <Button className="bg-red-500" />\n    </Card>\n  );\n}\n',
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "bg-red-500 restyles the component",
  );
});

test("leaves a package whose name only starts like the primitives package", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Chart } from "@acme/ui-extras";\n\nexport default function Fixture() {\n  return <Chart className="bg-red-500" />;\n}\n',
    },
    { primitives: ["@acme/ui/"] },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts classes that change how a primitive behaves, not how it looks", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { ScrollArea } from "@/design-system/components/scroll-area";\nimport { Text } from "@/design-system/components/text";\nimport { Textarea } from "@/design-system/components/textarea";\n\nexport default function Fixture() {\n  return (\n    <ScrollArea className="snap-x snap-mandatory overflow-x-auto overscroll-contain scroll-px-4">\n      <Text className="select-none whitespace-nowrap wrap-anywhere break-words">Save</Text>\n      <Button className="pointer-events-none touch-none will-change-transform overflow-hidden">\n        Save\n      </Button>\n      <Textarea className="resize-none scroll-py-3 field-sizing-content" />\n      <Text className="truncate">Save</Text>\n      <Text className="line-clamp-2 text-ellipsis">Save</Text>\n    </ScrollArea>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts classes that hide, stack or lay out a primitive in its parent", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import { Accordion } from "@/design-system/components/accordion";\nimport { Card } from "@/design-system/components/card";\nimport { ScrollBar } from "@/design-system/components/scroll-area";\n\nexport default function Fixture() {\n  return (\n    <div className="columns-3">\n      <Card className="@container/card isolate break-inside-avoid" />\n      <Card className="float-left clear-both columns-2 contents" />\n      <Accordion className="not-prose" />\n      <ScrollBar className="invisible md:visible" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an icon from the primitives folder", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import { Check } from "@/design-system/components/icons";\nimport { CrossIcon } from "@/design-system/components/icons/cross-icon";\nimport { IconBadge } from "@/design-system/components/icon-badge";\nimport { SpinnerIcon } from "@/design-system/components/spinner";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Check className="text-white rtl:-scale-x-100" />\n      <CrossIcon className="fill-gray-900 opacity-50" />\n      <SpinnerIcon className="animate-spin text-muted" />\n      <IconBadge className="bg-red-500" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "className on <IconBadge> can only place it or arrange its children: margin, size, position and flex or grid layout. bg-red-500 restyles the component. Use a prop, or add a variant in @/design-system/components/icon-badge.",
  ]);
});

test("leaves a primitive whose file has no look of its own", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport ButtonBase from "@/design-system/components/button-base";\nimport IconButton from "@/design-system/components/icon-button";\nimport { Tooltip } from "@/design-system/components/tooltip";\n\nexport default function Fixture() {\n  return (\n    <Tooltip.Root>\n      <Tooltip.Popup className="rounded-md bg-black px-2 text-white" />\n      <ButtonBase className="rounded-full bg-hover px-3" />\n      <IconButton className="rounded-full" />\n      <Button className="rounded-full" />\n    </Tooltip.Root>\n  );\n}\n',
    "src/design-system/components/button-base.tsx":
      'import type { ComponentProps } from "react";\n\n// A button with no look of its own, for a control only one screen draws.\nexport default function ButtonBase(props: ComponentProps<"button">) {\n  return <button type="button" {...props} />;\n}\n',
    "src/design-system/components/button.tsx":
      'import { cn } from "@/lib/utils";\n\nexport function Button({ className, ...props }: React.ComponentProps<"button">) {\n  return <button className={cn("rounded-md bg-black", className)} {...props} />;\n}\n',
    "src/design-system/components/icon-button.tsx":
      'import { Button } from "./button";\n\nexport default function IconButton(props: React.ComponentProps<typeof Button>) {\n  return <Button aria-label="Close" {...props} />;\n}\n',
    "src/design-system/components/tooltip.ts":
      '"use client";\n\nexport { Tooltip } from "@base-ui/react/tooltip";\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("<IconButton>");

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("<Button>");
});

const toggleGroup = (props: string) =>
  `import { ToggleGroup } from "@/design-system/components/toggle-group";\n\nexport default function Fixture() {\n  return (\n    <ToggleGroup\n      ${props}\n    />\n  );\n}\n`;

const SLOTS =
  'className="mt-2"\n      indicatorClassName="rounded-md border-neutral-200 bg-white"\n      optionClassName={cn("px-3", "text-xs")}';

test("reports each slot prop that restyles a primitive, with slots on", () => {
  const result = lint(
    "layout-only-classname",
    { "src/app/page.tsx": toggleGroup(SLOTS) },
    { slots: true },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "indicatorClassName on <ToggleGroup> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-md, border-neutral-200, bg-white restyle the component. Use a prop, or add a variant in @/design-system/components/toggle-group.",
    "optionClassName on <ToggleGroup> can only place it or arrange its children: margin, size, position and flex or grid layout. px-3, text-xs restyle the component. Use a prop, or add a variant in @/design-system/components/toggle-group.",
  ]);
});

test("leaves slot props alone unless slots is on", () => {
  const result = lint("layout-only-classname", {
    "src/app/page.tsx": toggleGroup(SLOTS),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a slot prop that places a part, one named for a state and one off the primitives", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Popover } from "@base-ui-components/react/popover";\nimport { CopyButton } from "@/design-system/components/copy-button";\nimport { FramedCard } from "@/design-system/components/framed-card";\nimport { CheckIcon } from "@/design-system/components/icons";\nimport { NavLink } from "@/design-system/components/nav-link";\nimport { Tabs } from "@/design-system/components/tabs";\nimport { Tooltip } from "@/design-system/components/tooltip";\nimport { Chart } from "./chart";\n\nexport default function Fixture({ iconClassName }: { iconClassName: string }) {\n  return (\n    <FramedCard innerClassName="flex h-full w-full flex-col">\n      <CopyButton iconClassName="size-4.5" />\n      <Tooltip popupClassName="max-w-64" />\n      <NavLink activeClassName="font-medium text-primary" />\n      <Tabs openPanelClassName="bg-gray-100" selectedTabClassName="text-primary" />\n      <Tooltip triggerClassName={iconClassName} />\n      <CheckIcon strokeClassName="stroke-gray-100" />\n      <Popover.Popup positionerClassName="rounded-md" />\n      <Chart tooltipClassName="rounded-md bg-black" />\n    </FramedCard>\n  );\n}\n',
    },
    { slots: true },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts slot classes the allow and allowFor options list", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import ButtonBase from "@/design-system/components/button-base";\nimport { Select } from "@/design-system/components/select";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <ButtonBase iconClassName="text-tertiary" />\n      <Select triggerClassName="bg-muted rounded-md" />\n    </div>\n  );\n}\n',
    },
    { allow: ["^bg-"], allowFor: { ButtonBase: [".*"] }, slots: true },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "triggerClassName on <Select> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-md restyles the component. Use a prop, or add a variant in @/design-system/components/select.",
  ]);
});

test("leaves a slot prop named for a state either way, such as inactiveClassName or hoverClassName", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { NavLink } from "@/design-system/components/nav-link";\nimport { Tabs } from "@/design-system/components/tabs";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <NavLink inactiveClassName="text-secondary" hoverClassName="bg-hover" />\n      <Tabs closedPanelClassName="opacity-0" focusedTabClassName="ring-2" uncheckedClassName="bg-transparent" />\n    </div>\n  );\n}\n',
    },
    { slots: true },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("accepts classes that set how text wraps, the same as whitespace", () => {
  const result = lint(
    "layout-only-classname",
    {
      "src/app/page.tsx":
        'import { Text } from "@/design-system/components/text";\nimport { Tooltip } from "@/design-system/components/tooltip";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Text className="text-balance md:text-pretty">Save</Text>\n      <Text className="text-nowrap sm:text-wrap">Save</Text>\n      <Tooltip popupClassName="max-w-64 text-pretty" />\n    </div>\n  );\n}\n',
    },
    { slots: true },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a local button that shadows the import", () => {
  const file = "src/page.tsx";
  expect(
    lint("layout-only-classname", {
      [file]:
        'import Button from "@/design-system/components/button"; function Widget(Button){return <Button className="bg-white"/>;}',
    })[file],
  ).toStrictEqual([]);
});
