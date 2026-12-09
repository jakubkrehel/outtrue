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
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Popover.Popup> has data-[starting-style]:scale-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--transform-origin).",
    "<DropdownMenu.Content> has data-[state=closed]:zoom-out-95 and no origin, so it scales from its own center and not from what opened it. Add origin-(--radix-dropdown-menu-content-transform-origin).",
  ]);
});

test("leaves a set origin, a dialog and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Popover.Popup className="origin-(--transform-origin) data-[starting-style]:scale-95" />',
        '<Dialog.Popup className="data-[starting-style]:scale-95" />',
        '<Popover.Popup className="data-[starting-style]:opacity-0" />',
        '<Popover.Popup className={cn("data-[starting-style]:scale-95", props.className)} />',
        '<Popover.Popup style={style} className="data-[starting-style]:scale-95" />',
        '<NavigationMenu.Content className="data-[state=closed]:zoom-out-95" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
