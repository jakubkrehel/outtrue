import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

import { both } from "../rules/rule.test-utils.ts";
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

const binary = fileURLToPath(new URL("../../baseline.mjs", import.meta.url));

const page =
  'import { Button } from "@/components/ui/button";\n\nexport default function Fixture() {\n  return <Button className="!mt-0" />;\n}\n';

function counted(fixture: Parameters<typeof both>[0]) {
  return both(fixture, (_directory, diagnostics) => {
    const result = spawnSync("node", [binary], {
      encoding: "utf8",
      input: JSON.stringify({ diagnostics }),
    });

    return {
      baseline: JSON.parse(result.stdout) as unknown,
      messages: diagnostics.map(({ message }) => message).join("\n"),
    };
  });
}

test("the binary counts violations and not what the plugin says about the config", () => {
  const missing = counted({
    files: { "src/app/page.tsx": page },
    rules: { "layout-only-classname": undefined, "no-important": undefined },
    settings: { primitives: "src/componets/ui" },
  });

  expect(missing.messages).toContain("which does not exist");

  expect(missing.baseline).toStrictEqual({
    "no-important": { "src/app/page.tsx": 1 },
  });

  const unset = counted({
    files: { "src/app/page.tsx": page },
    rules: { "layout-only-classname": undefined },
  });

  expect(unset.messages).toContain("No primitives folder is set");

  expect(unset.baseline).toStrictEqual({});

  const deprecated = counted({
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/page.tsx": page,
      "apps/web/src/components/ui/button.tsx": "export const Button = null;\n",
    },
    rules: { "layout-only-classname": undefined, "no-important": undefined },
    settings: { primitives: "apps/web/src/components/ui" },
  });

  expect(deprecated.baseline).toStrictEqual({
    "no-important": { "apps/web/src/app/page.tsx": 1 },
  });

  const lowered = counted({
    files: { "src/app/page.tsx": page },
    rules: { "no-important": { baseline: { "src/app/page.tsx": 3 } } },
  });

  expect(lowered.messages).toContain("Lower the baseline to 1");

  expect(lowered.baseline).toStrictEqual({});
});

test("a rule of the outtrue plugin is keyed with its plugin name", () => {
  const config = withBaseline(
    {
      rules: {
        "design-system/no-important": "error",
        "outtrue/no-comments": ["error", { jsdoc: true }],
      },
    },
    {
      "no-important": { "src/a.tsx": 1 },
      "outtrue/no-comments": { "src/a.tsx": 2 },
    },
  );

  expect(config.rules).toStrictEqual({
    "design-system/no-important": ["error", { baseline: { "src/a.tsx": 1 } }],
    "outtrue/no-comments": [
      "error",
      { baseline: { "src/a.tsx": 2 }, jsdoc: true },
    ],
  });

  const written = counted({
    files: {
      "src/app/page.tsx":
        '// the page\nexport default function Fixture() {\n  return <div className="!mt-0" />;\n}\n',
    },
    rules: { "no-important": undefined, "outtrue/no-comments": undefined },
  });

  expect(written.baseline).toStrictEqual({
    "no-important": { "src/app/page.tsx": 1 },
    "outtrue/no-comments": { "src/app/page.tsx": 1 },
  });
});
