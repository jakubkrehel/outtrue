import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

const PRIMITIVE = "export default function Fixture() {\n  return <div />;\n}\n";

test("reports raw controls and hand-built overlays", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="fixed inset-0">\n      <button type="button">Save</button>\n      <input type="hidden" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<button> rebuilds a primitive",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Dialog");
});

test("leaves the design system itself alone", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/design-system/components/toolbar.tsx":
      'export default function Fixture() {\n  return (\n    <button type="button">Save</button>\n  );\n}\n',
  });

  expect(result["src/design-system/components/toolbar.tsx"]).toHaveLength(0);
});

test("names the primitive for a radio input", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/radio.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <input type="radio" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Radio.");
});

test("only names primitives the design system has", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/input-field.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="fixed inset-0">\n      <button type="button">Save</button>\n      <textarea />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("trusts the elements option without looking for the files", () => {
  const result = lint(
    "no-rebuilt-primitives",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <a href="/">Home</a>;\n}\n',
    },
    { elements: { a: "Link" } },
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Link.");
});

test("leaves a hidden input and a status element that fills the screen", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/design-system/components/input.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <output className="fixed inset-0">\n      <input hidden readOnly value="name" />\n      <input readOnly value="name" />\n    </output>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<input> rebuilds a primitive",
  );
});

test("names Input only for an input that takes text", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/input.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <form>\n      <input type="checkbox" />\n      <input type="radio" />\n      <input type="submit" />\n      <input type="range" />\n      <input type="color" />\n      <input type="text" />\n      <input type="email" />\n      <input />\n    </form>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);
});

test("leaves a decorative layer that fills the screen", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <main>\n      <div aria-hidden className="fixed inset-0 bg-noise" />\n      <div className="pointer-events-none fixed inset-0" />\n      <div className="fixed inset-0 bg-black/50" />\n    </main>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("keeps an input of any type on an explicit input mapping", () => {
  const result = lint(
    "no-rebuilt-primitives",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <input type="checkbox" />;\n}\n',
    },
    { elements: { input: "Field" } },
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Field.");
});

test("leaves an element another component renders with its own look", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'import { Bubble } from "@/design-system/components/bubble";\nimport { Tabs } from "@/design-system/components/tabs";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Tabs.Tab render={(props) => <button {...props} type="button" />} value="a" />\n      <Tabs.Tab\n        render={(props, state) => {\n          return (\n            <button {...props} type="button">\n              {state.active ? "On" : "Off"}\n            </button>\n          );\n        }}\n        value="b"\n      />\n      <Bubble render={<button type="button" />}>Reply</Bubble>\n      <Bubble asChild>\n        <button type="button">Reply</button>\n      </Bubble>\n      <Tabs.Tab render={<button className="rounded-full bg-black" type="button" />} value="c" />\n      <Bubble asChild>\n        <button className="rounded-full" type="button">\n          Reply\n        </button>\n      </Bubble>\n      <Bubble render={(props) => <div {...props}><button type="button">Reply</button></div>} />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);
});

test("leaves a layer that sits behind the page", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <main>\n      <div className="fixed inset-0 -z-10 bg-linear-to-b from-white to-gray-100" />\n      <div className="fixed inset-0 z-50 bg-black/50" />\n    </main>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

const LABEL =
  'import { cn } from "@/lib/utils";\n\nexport default function Label({ className, ...props }) {\n  return <label className={cn("text-sm font-medium", className)} {...props} />;\n}\n';

test("names Label, Kbd and Separator for a hand-styled label, kbd and hr", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/kbd.tsx":
      'export default function Kbd(props) {\n  return <kbd className="rounded border px-1" {...props} />;\n}\n',
    "src/design-system/components/label.tsx": LABEL,
    "src/design-system/components/separator.tsx":
      'import { Separator as SeparatorPrimitive } from "radix-ui";\n\nexport function Separator(props) {\n  return <SeparatorPrimitive.Root className="h-px bg-gray-200" {...props} />;\n}\n',
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <form>\n      <label className="block text-sm font-medium" htmlFor="email">\n        Email <span className="text-red-600">*</span>\n      </label>\n      <hr className="my-4" />\n      <p>\n        Press <kbd className="rounded border px-1">K</kbd>\n      </p>\n    </form>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<label> rebuilds a primitive the design system already has. Use Label.",
    "<hr> rebuilds a primitive the design system already has. Use Separator.",
    "<kbd> rebuilds a primitive the design system already has. Use Kbd.",
  ]);
});

test("knows a Label or Separator built on a library part", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/label.tsx":
      'import * as LabelPrimitive from "@radix-ui/react-label";\n\nexport function Label(props) {\n  return <LabelPrimitive.Root {...props} />;\n}\n',
    "src/design-system/components/separator.tsx":
      'import { Separator } from "@base-ui/react/separator";\n\nexport default function Divider(props) {\n  return <Separator {...props} />;\n}\n',
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div>\n      <label htmlFor="name">{"Name"}</label>\n      <hr />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<label> rebuilds a primitive the design system already has. Use Label.",
    "<hr> rebuilds a primitive the design system already has. Use Separator.",
  ]);
});

test("leaves a label, kbd or hr the primitive of that name does not render", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/kbd.tsx":
      'export default function Kbd(props) {\n  return <span className="rounded border px-1" {...props} />;\n}\n',
    "src/design-system/components/label.tsx":
      'import { Slot } from "radix-ui";\n\nexport default function Label(props) {\n  return <span className="rounded-full bg-gray-100 px-2" {...props} />;\n}\n',
    "src/design-system/components/separator.tsx":
      'export default function Separator() {\n  return <div className="h-px bg-gray-200" />;\n}\n',
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div>\n      <label className="text-sm font-medium">Status</label>\n      <hr />\n      <kbd>K</kbd>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a label that wraps a control, an icon or an expression, and one only screen readers get", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/label.tsx": LABEL,
    "src/app/page.tsx":
      'import { Switch } from "@/design-system/components/switch";\nimport { IconWorld } from "@/icons";\n\nexport default function Fixture({ children, label, labelClass, t }) {\n  return (\n    <div>\n      <label htmlFor="search">\n        <IconWorld /> {t.webSearch} <Switch id="search" />\n      </label>\n      <label className="flex size-full cursor-pointer" htmlFor="cover">\n        <IconWorld />\n      </label>\n      <label className="sr-only" htmlFor="name">\n        Email\n      </label>\n      <label className={labelClass}>Name</label>\n      <label>{children}</label>\n      <label>\n        <span>{label}</span>\n      </label>\n      <label className="absolute inset-0" htmlFor="file" />\n      <label>\n        <input type="checkbox" /> Remember me\n      </label>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a label or hr that another component renders, class and all", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/design-system/components/label.tsx": LABEL,
    "src/design-system/components/separator.tsx":
      'export function Separator(props) {\n  return <hr className="h-px bg-gray-200" {...props} />;\n}\n',
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\nimport { Separator } from "@/design-system/components/separator";\n\nexport default function Fixture() {\n  return (\n    <div>\n      <Button variant="secondary" className="w-full" asChild>\n        <label htmlFor="cover-art" className="cursor-pointer">\n          Upload Artwork\n        </label>\n      </Button>\n      <Button render={<label htmlFor="cover-art" className="cursor-pointer">Upload</label>} />\n      <Separator asChild>\n        <hr className="my-4" />\n      </Separator>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a label and a table with no primitive of their own", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/field.tsx":
      'export function FieldLabel(props) {\n  return <label className="text-sm" {...props} />;\n}\n',
    "src/design-system/components/table.tsx":
      'export function Table(props) {\n  return <table className="w-full" {...props} />;\n}\n',
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div>\n      <label className="text-sm font-medium">Name</label>\n      <table className="w-full" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a tag whose only file of that name is an icon or a module with no component", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.ts":
      'import { cva } from "class-variance-authority";\n\nexport const buttonVariants = cva("rounded");\n',
    "src/design-system/icons/text-area.tsx":
      "export default function TextArea() {\n  return <svg />;\n}\n",
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <form>\n      <textarea />\n      <button type="submit">Send</button>\n    </form>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports any label the elements option maps", () => {
  const result = lint(
    "no-rebuilt-primitives",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return (\n    <label>\n      <input type="checkbox" /> Remember me\n    </label>\n  );\n}\n',
    },
    { elements: { label: "FieldLabel" } },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<label> rebuilds a primitive the design system already has. Use FieldLabel.",
  ]);
});

test("leaves a label styled as a surface, such as a button for a hidden file input", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/label.tsx": LABEL,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div>\n      <label htmlFor="avatar" className="cursor-pointer rounded-md bg-indigo-600 px-3 py-2 text-sm text-white">\n        Upload\n      </label>\n      <label htmlFor="file" className="flex h-32 items-center justify-center rounded-lg border-2 border-dashed">\n        Drop files here\n      </label>\n      <label htmlFor="theme" className="rounded px-2 py-1 hover:bg-gray-100">\n        Dark\n      </label>\n      <label htmlFor="name" className="text-sm font-medium">\n        Name\n      </label>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<label> rebuilds a primitive the design system already has. Use Label.",
  ]);
});

test("leaves an element in a file named after the primitive it would be told to use", () => {
  const kbd =
    'export function Kbd(props) {\n  return <kbd className="rounded border px-1" {...props} />;\n}\n';
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/kbd.tsx": kbd,
    "src/design-system/components/input.tsx": PRIMITIVE,
    "src/registry/base/ui/kbd.tsx": kbd,
    "src/registry/base/ui/input.tsx":
      'export function Input(props) {\n  return <input className="h-9 rounded-md border" {...props} />;\n}\n',
    "src/registry/base/ui/command.tsx":
      'export function CommandShortcut(props) {\n  return <kbd className="ms-auto text-xs" {...props} />;\n}\n',
  });

  expect(result["src/registry/base/ui/kbd.tsx"]).toHaveLength(0);

  expect(result["src/registry/base/ui/input.tsx"]).toHaveLength(0);

  expect(result["src/registry/base/ui/command.tsx"]).toStrictEqual([
    "<kbd> rebuilds a primitive the design system already has. Use Kbd.",
  ]);
});

test("reads a non-breaking space in a label the same in both linters", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/label.tsx": LABEL,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div>\n      <label className="text-sm">&nbsp;</label>\n      <label className="text-sm">&nbsp;Name</label>\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<label> rebuilds a primitive the design system already has. Use Label.",
  ]);
});

test("ignores inherited names and checks inputs whose hidden flag is false", () => {
  const file = "src/page.tsx";
  expect(
    lint("no-rebuilt-primitives", {
      "src/design-system/components/input.tsx": PRIMITIVE,
      [file]:
        "const view=<><constructor/><input hidden={false}/><input hidden/><input hidden={flag}/></>;",
    })[file],
  ).toStrictEqual([expect.stringContaining("<input> rebuilds")]);
});

test("honors explicit constructor mappings and empty opt-outs", () => {
  const file = "src/page.tsx";
  expect(
    lint(
      "no-rebuilt-primitives",
      { [file]: "const view=<><constructor/><button/></>;" },
      { elements: { constructor: "Widget", button: "" } },
    )[file],
  ).toStrictEqual([expect.stringContaining("<constructor> rebuilds")]);
});
