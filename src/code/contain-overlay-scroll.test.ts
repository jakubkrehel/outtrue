import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/contain-overlay-scroll";

const chained = (token: string, where: string) =>
  `${token} on ${where} lets a scroll past its end carry on into the page behind it. Add overscroll-contain.`;

const module = (imports: string[], body: string[]) =>
  `${imports.join("\n")}\n\nexport function Fixture({ className, open }: { className?: string; open: boolean }) {\n  return (\n    <>\n      ${body.join("\n      ")}\n    </>\n  );\n}\n`;

test("reports a Base UI popup that scrolls without containing it", () => {
  const result = lint(rule, {
    "src/menu.tsx": module(
      [
        'import { Menu } from "@base-ui/react/menu";',
        'import { Select as SelectPrimitive } from "@base-ui/react/select";',
        'import { Combobox } from "@base-ui-components/react/combobox";',
        'import { cn } from "@/lib/utils";',
      ],
      [
        "<Menu.Portal>",
        "  <Menu.Positioner>",
        '    <Menu.Popup className={cn("max-h-(--available-height) overflow-y-auto overflow-x-hidden p-1", className)} {...props} />',
        "  </Menu.Positioner>",
        "</Menu.Portal>",
        '<SelectPrimitive.List className="max-h-(--available-height) overflow-y-auto p-1" />',
        '<Combobox.Popup className="overflow-auto" />',
      ],
    ),
  });

  expect(result["src/menu.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "<Menu.Popup>"),
    chained("overflow-y-auto", "<SelectPrimitive.List>"),
    chained("overflow-auto", "<Combobox.Popup>"),
  ]);
});

test("reports Radix content that never locks the page", () => {
  const result = lint(rule, {
    "src/popover.tsx": module(
      [
        'import * as PopoverPrimitive from "@radix-ui/react-popover";',
        'import { HoverCard, Menubar } from "radix-ui";',
        'import { NavigationMenuContent } from "@radix-ui/react-navigation-menu";',
      ],
      [
        '<PopoverPrimitive.Content className="max-h-96 overflow-y-auto" />',
        '<HoverCard.Content className="overflow-y-scroll" />',
        '<Menubar.Content className="max-h-80 overflow-y-auto" />',
        '<NavigationMenuContent className="overflow-y-auto" />',
      ],
    ),
  });

  expect(result["src/popover.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "<PopoverPrimitive.Content>"),
    chained("overflow-y-scroll", "<HoverCard.Content>"),
    chained("overflow-y-auto", "<Menubar.Content>"),
    chained("overflow-y-auto", "<NavigationMenuContent>"),
  ]);
});

test("reports a project popover wrapper and a menu whose root turns modal off", () => {
  const result = lint(rule, {
    "src/nav.tsx": module(
      [
        'import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";',
        'import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";',
      ],
      [
        "<Popover open={open}>",
        "  <PopoverTrigger>Menu</PopoverTrigger>",
        '  <PopoverContent className="h-(--radix-popper-available-height) overflow-y-auto p-0" />',
        "</Popover>",
        "<DropdownMenuPrimitive.Root modal={false}>",
        '  <DropdownMenuPrimitive.Content className="max-h-72 overflow-y-auto" />',
        "</DropdownMenuPrimitive.Root>",
      ],
    ),
  });

  expect(result["src/nav.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "<PopoverContent>"),
    chained("overflow-y-auto", "<DropdownMenuPrimitive.Content>"),
  ]);
});

test("reads the modal of a Radix root imported by name", () => {
  const result = lint(rule, {
    "src/named.tsx": module(
      [
        'import { Content, Portal, Root } from "@radix-ui/react-popover";',
        'import { Root as MenuRoot, Content as MenuContent } from "@radix-ui/react-dropdown-menu";',
      ],
      [
        '<Root modal><Portal><Content className="max-h-64 overflow-y-auto" /></Portal></Root>',
        '<MenuRoot modal={false}><MenuContent className="max-h-64 overflow-y-auto" /></MenuRoot>',
      ],
    ),
  });

  expect(result["src/named.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "<MenuContent>"),
  ]);
});

test("reports a dialog, drawer or sheet whose root turns modal off", () => {
  const result = lint(rule, {
    "src/panel.tsx": module(
      [
        'import { Dialog } from "@base-ui/react/dialog";',
        'import { Drawer } from "@base-ui/react/drawer";',
        'import { Sheet, SheetContent } from "@/components/ui/sheet";',
      ],
      [
        "<Dialog.Root modal={false}>",
        "  <Dialog.Portal>",
        '    <Dialog.Popup className="max-h-[80vh] overflow-y-auto" />',
        "  </Dialog.Portal>",
        "</Dialog.Root>",
        '<Drawer.Root modal="trap-focus">',
        "  <Drawer.Portal>",
        "    <Drawer.Popup>",
        '      <div className="overflow-y-auto" />',
        "    </Drawer.Popup>",
        "  </Drawer.Portal>",
        "</Drawer.Root>",
        "<Sheet modal={false}>",
        '  <SheetContent className="overflow-y-auto" />',
        "</Sheet>",
        "<Dialog.Root>",
        '  <Dialog.Popup className="overflow-y-auto" />',
        "</Dialog.Root>",
        "<Sheet>",
        "  <Dialog.Root modal={false}>",
        '    <Dialog.Popup className="overflow-y-auto" />',
        "  </Dialog.Root>",
        "</Sheet>",
      ],
    ),
  });

  expect(result["src/panel.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "<Dialog.Popup>"),
    chained("overflow-y-auto", "this <div> in <Drawer.Popup>"),
    chained("overflow-y-auto", "<SheetContent>"),
  ]);
});

test("reports the outermost scroller inside a popup", () => {
  const result = lint(rule, {
    "src/list.tsx": module(
      [
        'import { Popover } from "@base-ui/react/popover";',
        'import { Command } from "cmdk";',
      ],
      [
        '<Popover.Popup className="p-1">',
        '  <div className="max-h-64 overflow-y-auto">',
        '    <div className="overflow-auto" />',
        "  </div>",
        "</Popover.Popup>",
        "<Popover.Popup>",
        "  <Command>",
        '    <Command.List className="max-h-72 overflow-y-auto" />',
        "  </Command>",
        "</Popover.Popup>",
        '<Popover.Popup className="max-h-96 overflow-y-auto">',
        '  <div className="flex flex-col gap-12 overflow-auto px-6 py-6" />',
        "</Popover.Popup>",
      ],
    ),
  });

  expect(result["src/list.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "this <div> in <Popover.Popup>"),
    chained("overflow-y-auto", "this <Command.List> in <Popover.Popup>"),
    chained("overflow-y-auto", "<Popover.Popup>"),
  ]);
});

test("reports a fixed panel and a dialog element in a file that leaves the page scrolling", () => {
  const result = lint(rule, {
    "src/console.tsx": module(
      ['import { cn } from "@/lib/utils";'],
      [
        '<div className={cn("fixed bottom-0 flex w-full flex-col overflow-x-hidden overflow-y-auto", { "select-none": open })} />',
        '<motion.aside className="fixed inset-y-0 left-0 w-72 overflow-y-auto" />',
        '<dialog className="max-h-[80vh] overflow-y-auto rounded-xl p-6" />',
      ],
    ),
  });

  expect(result["src/console.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "this fixed <div>"),
    chained("overflow-y-auto", "this fixed <motion.aside>"),
    chained("overflow-y-auto", "<dialog>"),
  ]);
});

test("leaves a scroller that is contained or whose page is locked", () => {
  const result = lint(rule, {
    "src/contained.tsx": module(
      [
        'import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";',
        'import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";',
        'import { Menu } from "@base-ui/react/menu";',
        'import * as SelectPrimitive from "@radix-ui/react-select";',
        'import { DropdownMenu, Popover } from "radix-ui";',
      ],
      [
        '<ComboboxPrimitive.List className="max-h-80 overflow-y-auto overscroll-contain" />',
        '<Menu.Popup className="overflow-y-auto md:overscroll-y-contain" />',
        '<Menu.Popup className="overflow-y-auto" style={{ overscrollBehavior: "contain" }} />',
        '<div className="fixed inset-0 overflow-y-auto overscroll-none" />',
        '<SelectPrimitive.Content className="relative max-h-96 overflow-y-auto rounded-2xl" />',
        '<DropdownMenu.Content className="max-h-72 overflow-y-auto" />',
        '<DialogPrimitive.Popup className="max-h-[85vh] overflow-y-auto rounded-2xl" />',
        '<Popover.Root modal><Popover.Content className="max-h-96 overflow-y-auto" /></Popover.Root>',
        "<DialogPrimitive.Popup>",
        '  <Menu.Popup className="max-h-64 overflow-y-auto" />',
        '  <div className="fixed inset-x-0 bottom-0 overflow-y-auto" />',
        "</DialogPrimitive.Popup>",
        "<DropdownMenu.Content>",
        '  <div className="max-h-64 overflow-y-auto" />',
        "</DropdownMenu.Content>",
      ],
    ),
  });

  expect(result["src/contained.tsx"]).toHaveLength(0);
});

test("leaves a fixed panel or dialog element in a file that locks page scroll", () => {
  const panel =
    '<nav className="fixed inset-0 z-20 max-h-screen w-full overflow-y-auto px-5 py-16" />';
  const result = lint(rule, {
    "src/body-style.tsx": module(
      ['import { useEffect } from "react";'],
      [
        '{useEffect(() => { document.body.style.overflow = open ? "hidden" : "auto"; }, [open])}',
        panel,
      ],
    ),
    "src/class-list.tsx": module(
      [],
      [
        '{document.documentElement.classList.toggle("overflow-hidden", open)}',
        '<dialog className="overflow-y-auto" />',
      ],
    ),
    "src/hook.tsx": module(
      ['import { useScrollLock } from "usehooks-ts";'],
      ["{useScrollLock()}", panel],
    ),
    "src/named.tsx": module(
      ['import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";'],
      ["{useLockBodyScroll(open)}", panel],
    ),
    "src/remove-scroll.tsx": module(
      ['import { RemoveScroll } from "react-remove-scroll";'],
      [panel],
    ),
    "src/locked-body.tsx": module(
      ['import { useLockedBody } from "usehooks-ts";'],
      ["{useLockedBody(open)}", panel],
    ),
    "src/held-body.tsx": module(
      [],
      [
        '{(() => { const { body } = window.document; body.style.overflow = "hidden"; })()}',
        panel,
      ],
    ),
    "src/set-property.tsx": module(
      [],
      [
        '{window.document.documentElement.style.setProperty("overflow", "hidden")}',
        panel,
      ],
    ),
    "src/focus-on.tsx": module(
      ['import { FocusOn } from "react-focus-on";'],
      [`<FocusOn>${panel}</FocusOn>`],
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a popup in a file that locks page scroll", () => {
  const popup = '<Popover.Popup className="max-h-64 overflow-y-auto" />';
  const result = lint(rule, {
    "src/remove-scroll.tsx": module(
      [
        'import { Popover } from "@base-ui/react/popover";',
        'import { RemoveScroll } from "react-remove-scroll";',
      ],
      [
        "<Popover.Portal>",
        "  <RemoveScroll>",
        `    <Popover.Positioner>${popup}</Popover.Positioner>`,
        "  </RemoveScroll>",
        "</Popover.Portal>",
      ],
    ),
    "src/hook.tsx": module(
      [
        'import { Popover } from "@base-ui/react/popover";',
        'import { useScrollLock } from "usehooks-ts";',
      ],
      ["{useScrollLock()}", popup],
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves what it cannot place or read", () => {
  const result = lint(rule, {
    "src/unknown.tsx": module(
      [
        'import { Menu } from "@base-ui/react/menu";',
        'import { Popover as Heroui, PopoverContent as HerouiContent } from "@heroui/react";',
        'import { SelectContent } from "@/components/ui/select";',
        'import { DropdownMenuContent } from "@/components/ui/dropdown-menu";',
        'import { popupClasses } from "@/styles";',
        'import { cn } from "@/lib/utils";',
        'import { Command as CommandPrimitive } from "cmdk";',
      ],
      [
        '<Menu.Popup className={cn(popupClasses, "overflow-y-auto")} />',
        '<Menu.Popup className={cn("p-1", open && "overflow-y-auto")} />',
        '<Menu.Popup className="md:overflow-y-auto" />',
        '<Menu.Popup className={(state) => cn("overflow-y-auto", state.open && "p-1")} />',
        '<SelectContent className="overflow-y-auto" />',
        '<DropdownMenuContent className="overflow-y-auto" />',
        '<Heroui><HerouiContent className="overflow-y-auto" /></Heroui>',
        '<CommandPrimitive.List className="max-h-[300px] scroll-py-1 overflow-y-auto overflow-x-hidden" />',
        '<nav className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto" />',
        '<div className="absolute top-full max-h-60 overflow-y-auto" />',
        '<Sheet><div className="fixed inset-y-0 right-0 overflow-y-auto" /></Sheet>',
        '<Menu.Popup><div className={styles.list}><div className="max-h-64 overflow-y-auto" /></div></Menu.Popup>',
        '<Menu.Popup><ScrollArea><div className="max-h-64 overflow-y-auto" /></ScrollArea></Menu.Popup>',
      ],
    ),
  });

  expect(result["src/unknown.tsx"]).toHaveLength(0);
});

test("reads the class functions, parts and locks it is given", () => {
  const files = {
    "src/custom.tsx": module(
      [
        'import { Menu } from "@base-ui/react/menu";',
        'import { useFreeze } from "@/hooks/use-freeze";',
      ],
      [
        '<Menu.Popup className={cx("max-h-64 overflow-y-auto")} />',
        '<Flyout.Panel className="overflow-y-auto" />',
      ],
    ),
    "src/locked.tsx": module(
      ['import { useFreeze } from "@/hooks/use-freeze";'],
      [
        "{useFreeze(open)}",
        '<div className="fixed inset-0 overflow-y-auto" />',
      ],
    ),
  };

  expect(lint(rule, files)).toStrictEqual({
    "src/custom.tsx": [],
    "src/locked.tsx": [chained("overflow-y-auto", "this fixed <div>")],
  });
  expect(
    lint(rule, files, {
      functions: ["cx"],
      locks: ["useFreeze"],
      parts: ["Flyout.Panel"],
    }),
  ).toStrictEqual({
    "src/custom.tsx": [
      chained("overflow-y-auto", "<Menu.Popup>"),
      chained("overflow-y-auto", "<Flyout.Panel>"),
    ],
    "src/locked.tsx": [],
  });
});

test("adds overscroll-contain beside the overflow class it reports", () => {
  expect(
    fixed(
      rule,
      module(
        [
          'import { Menu } from "@base-ui/react/menu";',
          'import { cn } from "@/lib/utils";',
        ],
        [
          '<Menu.Popup className={cn("max-h-64 overflow-y-auto p-1", className)} />',
          '<div className="fixed inset-0 overflow-auto bg-white" />',
        ],
      ),
    ),
  ).toBe(
    module(
      [
        'import { Menu } from "@base-ui/react/menu";',
        'import { cn } from "@/lib/utils";',
      ],
      [
        '<Menu.Popup className={cn("max-h-64 overflow-y-auto overscroll-contain p-1", className)} />',
        '<div className="fixed inset-0 overflow-auto overscroll-contain bg-white" />',
      ],
    ),
  );
});

test("leaves the fix to the author when the class lives in a constant or a template", () => {
  const code = module(
    ['import { Menu } from "@base-ui/react/menu";'],
    [
      "<Menu.Popup className={popup} />",
      `<Menu.Popup className={\`max-h-64 overflow-y-auto \${className}\`} />`,
    ],
  ).replace(
    "export function",
    'const popup = "max-h-64 overflow-y-auto";\n\nexport function',
  );

  expect(fixed(rule, code)).toBe(code);
  expect(lint(rule, { "src/menu.tsx": code })["src/menu.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "<Menu.Popup>"),
    chained("overflow-y-auto", "<Menu.Popup>"),
  ]);
});

test("reads JSX entities and leaves partial, shadowed and overridden classes alone", () => {
  const code = [
    'const cls = "fixed overflow-auto";',
    'function Local(){ const cls = "relative"; return <div className={cls}/>; }',
    "const panel = <>",
    '<div className="fixed overflow-auto &#111;verscroll-contain"/>',
    '<div className="fixed&#32;overflow-y-auto"/>',
    '<div className={`fixed md:${"overflow-y-auto"}`}/>',
    '<div className="fixed overflow-auto" {...{className:"relative"}}/>',
    "</>;",
  ].join("\n");
  expect(lint(rule, { "src/page.tsx": code })["src/page.tsx"]).toStrictEqual([
    chained("overflow-y-auto", "this fixed <div>"),
  ]);
  expect(fixed(rule, code)).toBe(code);
});

test("reading overflow or testing a class does not lock the page", () => {
  const panel = 'const panel=<div className="fixed overflow-auto"/>;';
  const result = lint(rule, {
    "src/styles.tsx": panel + "const previous = document.body.style.overflow;",
    "src/classes.tsx":
      panel + 'document.body.classList.contains("overflow-hidden");',
  });
  for (const file of ["src/styles.tsx", "src/classes.tsx"])
    expect(result[file]).toStrictEqual([
      chained("overflow-auto", "this fixed <div>"),
    ]);
});

test("a nested spread can replace the scrolling classes", () => {
  const code = module(
    ['const override = { className: "relative" };'],
    [
      '<div className="fixed overflow-y-auto" {...{...override, title: "hello"}} />',
    ],
  );
  expect(fixed(rule, code)).toBe(code);
  expect(lint(rule, { "src/menu.tsx": code })["src/menu.tsx"]).toEqual([]);
});

test("a computed key inside a nested spread may replace the class", () => {
  const code = module(
    ['const k = "className";'],
    ['<div className="fixed overflow-y-auto" {...{...{[k]: "relative"}}} />'],
  );
  expect(lint(rule, { "src/menu.tsx": code })["src/menu.tsx"]).toEqual([]);
});
