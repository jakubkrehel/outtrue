import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/origin-from-trigger";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a popup that scales from its center", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Popover.Popup className="data-[starting-style]:scale-95 transition-[scale,opacity]" />',
        '<DropdownMenu.Content className="data-[state=closed]:zoom-out-95" />',
        '<DropdownMenuPrimitive.SubContent className="data-[state=open]:zoom-in-95" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Popover.Popup> has data-[starting-style]:scale-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--transform-origin).",
    "<DropdownMenu.Content> has data-[state=closed]:zoom-out-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-dropdown-menu-content-transform-origin).",
    "<DropdownMenuPrimitive.SubContent> has data-[state=open]:zoom-in-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-dropdown-menu-content-transform-origin).",
  ]);
});

test("reports origin-center, which is the center it already scales from", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<Menu.Popup className="origin-center data-[ending-style]:scale-95" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Menu.Popup> has data-[ending-style]:scale-95 and origin-center, so it scales from its own center and not from what opened it. Write origin-(--transform-origin) in place of origin-center.",
  ]);
});

test("writes the Tailwind 3 form of the class on Tailwind 3", () => {
  const result = lint(rule, {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^3.4.4" },
    }),
    "src/app/page.tsx": page(
      '<PopoverPrimitive.Content className="data-[state=open]:zoom-in-95" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<PopoverPrimitive.Content> has data-[state=open]:zoom-in-95 and no origin, so it scales from its own center and not from what opened it. Add origin-[var(--radix-popover-content-transform-origin)].",
  ]);
});

test("leaves a set origin, a dialog and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Popover.Popup className="origin-(--transform-origin) data-[starting-style]:scale-95" />',
        '<Popover.Popup className="[transform-origin:var(--transform-origin)] data-[starting-style]:scale-95" />',
        '<Select.Popup className="origin-center data-[side=top]:origin-bottom data-[starting-style]:scale-95" />',
        '<Dialog.Popup className="data-[starting-style]:scale-95" />',
        '<Popover.Popup className="data-[starting-style]:opacity-0" />',
        '<Popover.Popup style={style} className="data-[starting-style]:scale-95" />',
        '<NavigationMenu.Content className="data-[state=closed]:zoom-out-95" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the classes of a wrapper that merges the caller's className", () => {
  const result = lint(rule, {
    "src/components/ui/popover.tsx": [
      'import { Popover as PopoverPrimitive, Tooltip as TooltipPrimitive, DropdownMenu as DropdownMenuPrimitive } from "radix-ui";',
      "",
      'const base = "data-[state=open]:animate-in data-[state=open]:zoom-in-95";',
      "",
      "export function PopoverContent({ className, ...props }) {",
      "  return <PopoverPrimitive.Content className={cn('z-50 w-72 data-[state=open]:animate-in data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95', className)} {...props} />;",
      "}",
      "",
      "export function TooltipContent({ className, ...props }) {",
      "  return <TooltipPrimitive.Content className={cn('animate-in fade-in-0 zoom-in-95 data-[state=closed]:zoom-out-95', className)} {...props} />;",
      "}",
      "",
      "export function DropdownMenuSubContent({ className, ...props }) {",
      "  return <DropdownMenuPrimitive.SubContent className={cn('data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95', className)} {...props} />;",
      "}",
      "",
      "export function HoverCardContent(props) {",
      "  const local = `${base} rounded-md`;",
      "  return <HoverCardPrimitive.Content {...props} className={cn(local, { shadow: props.raised }, props.className)} />;",
      "}",
      "",
      "export function Popup(props) {",
      '  return <Popover.Popup className={cn("data-[starting-style]:scale-95", props.className)} />;',
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/components/ui/popover.tsx"]).toStrictEqual([
    "<PopoverPrimitive.Content> has data-[state=closed]:zoom-out-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-popover-content-transform-origin).",
    "<TooltipPrimitive.Content> has zoom-in-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-tooltip-content-transform-origin).",
    "<DropdownMenuPrimitive.SubContent> has data-[state=open]:zoom-in-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-dropdown-menu-content-transform-origin).",
    "<HoverCardPrimitive.Content> has data-[state=open]:zoom-in-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-hover-card-content-transform-origin).",
    "<Popover.Popup> has data-[starting-style]:scale-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--transform-origin).",
  ]);
});

test("reports origin-center written with the v4 state variants", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "<Popover.Popup className='origin-center transition-[scale,opacity] data-starting-style:scale-96' />",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Popover.Popup> has data-starting-style:scale-96 and origin-center, so it scales from its own center and not from what opened it. Write origin-(--transform-origin) in place of origin-center.",
  ]);
});

test("leaves a wrapper whose classes it cannot read or that sets an origin", () => {
  const result = lint(rule, {
    "src/components/ui/select.tsx": [
      'import { popupClasses } from "./classes";',
      "",
      "export function SelectPopup({ className, ...props }) {",
      "  return <Select.Popup className={cn(popupClasses, className)} {...props} />;",
      "}",
      "",
      "export function PopoverContent({ className, ...props }) {",
      "  return <PopoverPrimitive.Content className={cn('origin-(--radix-popover-content-transform-origin) data-[state=open]:zoom-in-95', className)} {...props} />;",
      "}",
      "",
      "export function SidedContent({ className, side, ...props }) {",
      "  return <PopoverPrimitive.Content className={cn('data-[state=open]:zoom-in-95', side === 'top' && 'origin-bottom', className)} {...props} />;",
      "}",
      "",
      "export function StaticContent({ className }) {",
      "  return <PopoverPrimitive.Content className={cn('zoom-in-95', className)} />;",
      "}",
      "",
      "export function HookContent({ className }) {",
      "  const floating = useFloating();",
      "  return <PopoverPrimitive.Content className={cn('data-[state=open]:zoom-in-95', className)} {...floating} />;",
      "}",
      "",
      "export function CalledContent({ className }) {",
      "  return <PopoverPrimitive.Content className={cn('data-[state=open]:zoom-in-95', classesFor(className))} />;",
      "}",
      "",
      "export function LetContent({ className }) {",
      "  let extra = 'origin-top';",
      "  return <PopoverPrimitive.Content className={cn('data-[state=open]:zoom-in-95', extra, className)} />;",
      "}",
      "",
      "function renderContent({ className }) {",
      "  return <PopoverPrimitive.Content className={cn('data-[state=open]:zoom-in-95', className)} />;",
      "}",
      "",
      "export function Others() {",
      "  return (",
      "    <>",
      "      <Dialog.Popup className='data-starting-style:scale-98' />",
      "      <Tooltip.Popup className='data-starting-style:opacity-0' />",
      "      <Popover.Popup style={{ transformOrigin: 'var(--transform-origin)' }} className='data-starting-style:scale-96' />",
      "      <DropdownMenuContent className='origin-center!' />",
      "    </>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/components/ui/select.tsx"]).toHaveLength(0);
});
