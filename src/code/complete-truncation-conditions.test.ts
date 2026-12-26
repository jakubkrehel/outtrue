import { expect, test } from "vitest";
import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/complete-truncation";

test("requires a definite flex layout and truncation before adding min-w-0", () => {
  const code = `const view = <>
 <div className={cn(wide && "flex")}><div><p className={cn(!wide && "truncate")}>{title}</p></div></div>
 <div className="flex"><div><p className={cn(wide && "truncate")}>{title}</p></div></div>
 <div className={cn(wide && "flex")}><div><p className="truncate">{title}</p></div></div>
 </>`;
  expect(lint(rule, { "src/page.tsx": code })["src/page.tsx"]).toStrictEqual(
    [],
  );
  expect(fixed(rule, code)).toBe(code);
});

test("line-clamp-none neither clips nor prevents wrapping", () => {
  expect(
    lint(rule, {
      "src/page.tsx":
        'const view=<p className="text-ellipsis line-clamp-none" />',
    })["src/page.tsx"],
  ).toStrictEqual([
    "text-ellipsis draws no ellipsis without overflow-hidden and whitespace-nowrap. Write truncate, which sets all three.",
  ]);
});
