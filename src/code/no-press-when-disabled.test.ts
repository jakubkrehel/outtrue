import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-press-when-disabled";

const manifest = (version: string) => ({
  "package.json": JSON.stringify({ devDependencies: { tailwindcss: version } }),
});

const tailwind4 = manifest("^4.1.0");

const page = (body: string, imports = "") =>
  `import { cn } from "@/lib/cn";\nimport { motion } from "motion/react";\n${imports}\nexport default function Fixture({ busy, enabled, ready, props }: { busy: boolean; enabled: boolean; ready: boolean; props: object }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a press on a button that can be disabled", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<button disabled={!enabled} className="transition-[scale,background-color] duration-200 ease-out active:scale-[0.97]" />',
        '<button type="button" disabled={busy} className={cn("transition-[border-color,transform] duration-150", "active:scale-[0.98]")} />',
        '<button disabled className="[&_svg]:pointer-events-none hover:active:scale-95" />',
        '<input type="submit" disabled={busy} className="active:scale-95" />',
        '<motion.button disabled={busy} className="active:scale-95" />',
        '<button {...props} className="active:scale-95 disabled:opacity-50" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "active:scale-[0.97] still scales this <button> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-[0.97].",
    "active:scale-[0.98] still scales this <button> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-[0.98].",
    "hover:active:scale-95 still scales this <button> while it is disabled, because :active matches a disabled button. Write hover:not-disabled:active:scale-95.",
    "active:scale-95 still scales this <input> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-95.",
    "active:scale-95 still scales this <motion.button> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-95.",
    "active:scale-95 still scales this <button> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-95.",
  ]);
});

test("reports a press on a Base UI or Radix part that can be disabled", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<CheckboxPrimitive.Root {...props} className={cn("transition-transform active:scale-97 disabled:opacity-50", props)} />',
        '<Checkbox.Root disabled={busy} className="active:scale-95" />',
        '<Button disabled={busy} className="active:scale-95" />',
      ].join("\n      "),
      'import * as CheckboxPrimitive from "@radix-ui/react-checkbox";\nimport { Checkbox } from "@base-ui/react/checkbox";\nimport { Button } from "@base-ui/react/button";\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "active:scale-97 still scales <CheckboxPrimitive.Root> while it is disabled, because :active ignores data-disabled. Write not-data-disabled:active:scale-97.",
    "active:scale-95 still scales <Checkbox.Root> while it is disabled, because :active ignores data-disabled. Write not-data-disabled:active:scale-95.",
    "active:scale-95 still scales <Button> while it is disabled, because :active ignores data-disabled. Write not-data-disabled:active:scale-95.",
  ]);
});

test("reports a class list whose disabled styles show it can be disabled", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/components/button.tsx": `import { cva } from "class-variance-authority";\n\nexport const buttonVariants = cva("inline-flex transition-transform active:scale-96 disabled:opacity-50", {\n  variants: { size: { sm: "h-8 data-disabled:opacity-50 active:scale-[0.98]" } },\n});\n\nexport const quiet = cva("inline-flex active:scale-96");\n`,
  });

  expect(result["src/components/button.tsx"]).toStrictEqual([
    "active:scale-96 still scales this element while it is disabled, because :active matches a disabled button, and disabled:opacity-50 shows it can be disabled. Write not-disabled:active:scale-96.",
    "active:scale-[0.98] still scales this element while it is disabled, because :active matches a disabled button, and disabled:opacity-50 shows it can be disabled. Write not-disabled:active:scale-[0.98].",
  ]);
});

test("writes the Tailwind 3 guard on Tailwind 3", () => {
  const result = lint(rule, {
    ...manifest("^3.4.4"),
    "src/app/page.tsx": page(
      [
        '<button disabled={busy} className="active:scale-95" />',
        '<Switch.Root disabled={busy} className="active:scale-95" />',
      ].join("\n      "),
      'import { Switch } from "radix-ui";\n',
    ),
    "src/button.ts":
      'import { cva } from "cva";\n\nexport const button = cva("active:scale-95 disabled:opacity-50");\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "active:scale-95 still scales this <button> while it is disabled, because :active matches a disabled button. Write enabled:active:scale-95.",
    "active:scale-95 still scales <Switch.Root> while it is disabled, because :active ignores data-disabled. Write [&:not([data-disabled])]:active:scale-95.",
  ]);
  expect(result["src/button.ts"]).toStrictEqual([
    "active:scale-95 still scales this element while it is disabled, because :active matches a disabled button, and disabled:opacity-50 shows it can be disabled. Write [&:not(:disabled)]:active:scale-95.",
  ]);
});

test("leaves a press that is guarded or cannot happen while disabled", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<button className="transition-transform active:scale-96">Copy</button>',
        '<button disabled={busy} className="transition-transform enabled:active:scale-96 disabled:opacity-50" />',
        '<button disabled={busy} className="not-disabled:active:scale-96" />',
        '<button disabled={busy} className="[&:not(:disabled)]:active:scale-96" />',
        '<button disabled={busy} className="active:scale-96 disabled:pointer-events-none disabled:opacity-50" />',
        '<button disabled={busy} className="active:scale-96 disabled:scale-100" />',
        '<button disabled={busy} className={cn("active:scale-95", busy && "pointer-events-none")} />',
        '<button disabled={busy} className={cn("active:scale-95", { "pointer-events-none": busy })} />',
        '<button disabled={!ready} className={cn("transition-transform", ready && "active:scale-[0.99]")} />',
        '<button disabled={!ready} className={cn({ "active:scale-[0.99]": ready })} />',
        '<button disabled={!ready} className={ready ? "active:scale-95" : "opacity-50"} />',
        '<button disabled={false} className="active:scale-95" />',
        '<button aria-disabled={busy} className="active:scale-95 aria-disabled:opacity-50" />',
        '<button {...props} className="active:scale-95 aria-disabled:opacity-50" />',
        '<button disabled={busy} className="active:scale-95 aria-disabled:scale-100" />',
        '<button disabled={busy} className="active:scale-100 group-active:scale-95 peer-active:scale-95 active:scale-x-95" />',
        '<a aria-disabled={busy} className="active:scale-95" />',
        '<div disabled={busy} className="active:scale-95" />',
        '<Button disabled={busy} className="active:scale-95" />',
        '<Slider.Thumb className="active:scale-110 data-disabled:pointer-events-none" />',
        '<Slot disabled={busy} className="active:scale-95" />',
        '<Checkbox.Root className="active:scale-95" />',
      ].join("\n      "),
      'import { Slider } from "@base-ui/react/slider";\nimport { Checkbox } from "@base-ui/react/checkbox";\nimport { Slot } from "radix-ui";\n',
    ),
    "src/components/button.ts": `import { cva } from "class-variance-authority";\n\nexport const plain = cva("active:scale-95");\nexport const opted = cva("active:scale-95 disabled:opacity-50", { compoundVariants: [{ disabled: false, className: "active:scale-90" }] });\nexport const flat = cva("disabled:opacity-50", { variants: { disabled: { false: "active:scale-95" } } });\n`,
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
  expect(result["src/components/button.ts"]).toStrictEqual([
    "active:scale-95 still scales this element while it is disabled, because :active matches a disabled button, and disabled:opacity-50 shows it can be disabled. Write not-disabled:active:scale-95, and turn active:scale-90 into not-disabled:active:scale-90 so it still wins.",
  ]);
});

test("inserts the guard before active", () => {
  expect(
    fixed(
      rule,
      page(
        '<button disabled={busy} className="transition-transform duration-150 active:scale-[0.96]" />',
      ),
      undefined,
      tailwind4,
    ),
  ).toBe(
    page(
      '<button disabled={busy} className="transition-transform duration-150 not-disabled:active:scale-[0.96]" />',
    ),
  );
});

test("names the other press tokens the guard would outweigh and leaves the fix out", () => {
  const code = page(
    [
      '<button disabled={busy} className={cn("active:scale-95", ready && "active:scale-100")} />',
      '<button disabled={busy} className="active:scale-[0.98] motion-reduce:active:scale-100 md:active:scale-90" />',
    ].join("\n      "),
  );
  expect(fixed(rule, code, undefined, tailwind4)).toBe(code);
  expect(
    lint(rule, { ...tailwind4, "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([
    "active:scale-95 still scales this <button> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-95, and turn active:scale-100 into not-disabled:active:scale-100 so it still wins.",
    "active:scale-[0.98] still scales this <button> while it is disabled, because :active matches a disabled button. Write not-disabled:active:scale-[0.98], and turn motion-reduce:active:scale-100 into motion-reduce:not-disabled:active:scale-100 so it still wins.",
    "md:active:scale-90 still scales this <button> while it is disabled, because :active matches a disabled button. Write md:not-disabled:active:scale-90, and turn motion-reduce:active:scale-100 into motion-reduce:not-disabled:active:scale-100 so it still wins.",
  ]);
});

test("leaves a press whose class list holds classes it cannot read", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<button disabled={busy} className={cn(buttonVariants({ variant: "ghost" }), "active:scale-95")} />',
        '<button disabled={busy} className={cn(base, "active:scale-95")} />',
        '<button disabled={busy} className={cn(styles.button, "active:scale-95")} />',
        "<button disabled={busy} className={`${base} active:scale-95`} />",
        '<button disabled={busy} className={cn("active:scale-95", { [styles.on]: busy })} />',
      ].join("\n      "),
      'import { buttonVariants } from "@/components/ui/button";\nimport styles from "./page.module.css";\nconst base = cn("disabled:pointer-events-none");\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the caller's className and module constants as known", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/components/checkbox.tsx": [
      'import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";',
      'import { cn } from "@/lib/cn";',
      "",
      'const sizes = { md: { root: "size-5" }, sm: { root: "size-4" } };',
      "",
      'export default function Checkbox({ className, size = "md", ...props }) {',
      '  return <CheckboxPrimitive.Root className={cn("transition-transform active:scale-97 disabled:opacity-50", sizes[size].root, className, { "opacity-50": props.busy })} {...props} />;',
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/components/checkbox.tsx"]).toStrictEqual([
    "active:scale-97 still scales <CheckboxPrimitive.Root> while it is disabled, because :active ignores data-disabled. Write not-data-disabled:active:scale-97.",
  ]);
});

test("leaves parts whose disabled prop sets no data-disabled", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx": page(
      [
        '<Dialog.Close disabled={busy} className="active:scale-95" />',
        '<Dialog.Trigger asChild disabled={busy} className="active:scale-95"><button /></Dialog.Trigger>',
        '<Tooltip.Trigger disabled={busy} className="active:scale-95" />',
        '<Slot disabled={busy} className="active:scale-95" />',
      ].join("\n      "),
      'import { Dialog, Slot } from "radix-ui";\nimport { Tooltip } from "@base-ui/react/tooltip";\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("writes a guard every Tailwind version has when it cannot read the version", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button disabled={busy} className="active:scale-95" />',
        '<SwitchPrimitive.Root disabled={busy} className="active:scale-95" />',
      ].join("\n      "),
      'import * as SwitchPrimitive from "@radix-ui/react-switch";\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "active:scale-95 still scales this <button> while it is disabled, because :active matches a disabled button. Write enabled:active:scale-95.",
    "active:scale-95 still scales <SwitchPrimitive.Root> while it is disabled, because :active ignores data-disabled. Write [&:not([data-disabled])]:active:scale-95.",
  ]);
});

test("reads an entity between classes the same in both linters", () => {
  const result = lint(rule, {
    ...tailwind4,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return <button className="hover:bg-muted&#32;active:scale-95" disabled type="button">Save</button>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.[0]).toContain(
    "active:scale-95 still scales this <button> while it is disabled",
  );
});

test("keeps descendant presses, resets and disabled evidence separate from the button", () => {
  const code = page(
    [
      '<button disabled className="[&_svg]:active:scale-95"><svg /></button>',
      '<button {...props} className="active:scale-95 *:disabled:opacity-50" />',
      '<button disabled className="active:scale-95 [&_svg]:disabled:scale-100 **:active:scale-90"><svg /></button>',
    ].join("\n"),
  );
  expect(fixed(rule, code, undefined, tailwind4)).toBe(
    code.replace(
      '="active:scale-95 [&_svg]',
      '="not-disabled:active:scale-95 [&_svg]',
    ),
  );
});

test("leaves all presses alone when a repeated responsive override cannot be fixed", () => {
  const code = page(
    '<button disabled={busy} className="active:scale-95 md:active:scale-90 md:active:scale-90" />',
  );
  expect(fixed(rule, code, undefined, tailwind4)).toBe(code);
  const unique = code.replace(" md:active:scale-90", "");
  expect(fixed(rule, unique, undefined, tailwind4)).toBe(
    unique.replaceAll("active:", "not-disabled:active:"),
  );
});

test("ignores absent disabled flags and locally bound UI components", () => {
  const code = `import { Checkbox } from "@base-ui/react/checkbox";
    function Bar({ Checkbox }) {
      return <>
        <button disabled={null} className="active:scale-95" />
        <input disabled={undefined} className="active:scale-95" />
        <Checkbox disabled className="active:scale-95" />
        <Checkbox.Root disabled className="active:scale-95" />
      </>;
    }`;
  expect(
    lint(rule, { ...tailwind4, "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([]);
});
