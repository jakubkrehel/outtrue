import { expect, test } from "vitest";
import { lint } from "../rules/rule.test-utils.ts";

test("translating paste does not register a listener", () => {
  const result = lint("no-paste-block", {
    "src/input.tsx":
      '<input placeholder={t("paste")} onPaste={event => event.preventDefault()} />',
  });
  expect(result["src/input.tsx"]).toHaveLength(1);
});
