import { expect, test } from "vitest";

import { withBaseline } from "./baseline.ts";

const recommended = {
  rules: {
    "design-system/no-important": "error",
    "design-system/no-raw-values": "error",
    "design-system/one-way-imports": "error",
  },
};

test("gives each configured rule its part of the baseline", () => {
  const config = withBaseline(
    {
      extends: [recommended],
      rules: {
        "design-system/no-important": "off",
        "design-system/no-raw-values": ["warn", { spacing: 8 }],
      },
    },
    {
      "no-important": { "src/a.tsx": 1 },
      "no-raw-values": { "src/a.tsx": 2 },
      "no-template-classname": { "src/a.tsx": 3 },
      "one-way-imports": { "src/b.tsx": 4 },
    },
  );

  expect(config.rules).toStrictEqual({
    "design-system/no-important": "off",
    "design-system/no-raw-values": [
      "warn",
      { baseline: { "src/a.tsx": 2 }, spacing: 8 },
    ],
    "design-system/one-way-imports": [
      "error",
      { baseline: { "src/b.tsx": 4 } },
    ],
  });

  expect(config.extends).toStrictEqual([recommended]);
});
