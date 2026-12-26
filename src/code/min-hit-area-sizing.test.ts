import { expect, test } from "vitest";
import { lint } from "../rules/rule.test-utils.ts";

test("leaves conflicting size and axis utilities in either order", () => {
  const result = lint("min-hit-area", {
    "src/buttons.tsx":
      '<><button className="size-4 w-10! h-10!" /><button className="w-10 h-10 size-4" /></>',
  });
  expect(result["src/buttons.tsx"]).toStrictEqual([]);
});

test("skips hit area advice when the scale is zero", () => {
  const result = lint(
    "min-hit-area",
    { "src/button.tsx": '<button className="size-[16px]" />' },
    { spacing: 0 },
  );
  expect(result["src/button.tsx"]).toStrictEqual([]);
});
