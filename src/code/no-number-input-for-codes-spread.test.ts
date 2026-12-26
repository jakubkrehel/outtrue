import { expect, test } from "vitest";
import { lint } from "../rules/rule.test-utils.ts";

test("requires both code field attributes after the last spread", () => {
  const result = lint("no-number-input-for-codes", {
    "src/type.tsx":
      '<input type="number" {...{type:"text"}} autoComplete="one-time-code" />',
    "src/code.tsx":
      '<input autoComplete="one-time-code" {...props} type="number" />',
    "src/before.tsx":
      '<input {...props} type="number" autoComplete="one-time-code" />',
  });
  expect(result["src/type.tsx"]).toStrictEqual([]);
  expect(result["src/code.tsx"]).toStrictEqual([]);
  expect(result["src/before.tsx"]).toHaveLength(1);
});
