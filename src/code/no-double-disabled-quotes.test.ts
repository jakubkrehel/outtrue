import { expect, test } from "vitest";
import { lint } from "../rules/rule.test-utils.ts";

test("reads single-quoted disabled states by value", () => {
  const result = lint("no-double-disabled", {
    "src/on.tsx": "<button disabled aria-disabled='true' />",
    "src/off.tsx": "<button disabled='false' aria-disabled='false' />",
    "src/conditional.tsx":
      "<button disabled={busy} aria-disabled={busy ? 'true' : 'false'} />",
  });
  expect(result["src/on.tsx"]).toHaveLength(1);
  expect(result["src/off.tsx"]).toStrictEqual([]);
  expect(result["src/conditional.tsx"]).toHaveLength(1);
});
