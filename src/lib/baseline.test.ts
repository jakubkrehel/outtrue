import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { beforeAll, expect, expectTypeOf, test } from "vitest";

import { both } from "../rules/rule.test-utils.ts";
import { withBaseline } from "./baseline.ts";

const recommended = {
  rules: {
    "outtrue/no-important": "error",
    "outtrue/no-raw-values": "error",
    "outtrue/one-way-imports": "error",
  },
};

test("gives each configured rule its part of the baseline", () => {
  const config = withBaseline(
    {
      extends: [recommended],
      rules: {
        "outtrue/no-important": "off",
        "outtrue/no-raw-values": ["warn", { spacing: 8 }],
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
    "outtrue/no-important": "off",
    "outtrue/no-raw-values": [
      "warn",
      { baseline: { "src/a.tsx": 2 }, spacing: 8 },
    ],
    "outtrue/one-way-imports": ["error", { baseline: { "src/b.tsx": 4 } }],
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
    "outtrue/no-important": { "src/app/page.tsx": 1 },
  });

  const unset = counted({
    files: { "src/app/page.tsx": page },
    rules: { "layout-only-classname": undefined },
  });

  expect(unset.messages).toBe("");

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
    "outtrue/no-important": { "apps/web/src/app/page.tsx": 1 },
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
        "outtrue/no-important": "error",
        "outtrue/no-comments": ["error", { jsdoc: true }],
      },
    },
    {
      "no-important": { "src/a.tsx": 1 },
      "outtrue/no-comments": { "src/a.tsx": 2 },
    },
  );

  expect(config.rules).toStrictEqual({
    "outtrue/no-important": ["error", { baseline: { "src/a.tsx": 1 } }],
    "outtrue/no-comments": [
      "error",
      { baseline: { "src/a.tsx": 2 }, jsdoc: true },
    ],
  });

  expectTypeOf(config.rules["outtrue/no-important"]).not.toBeString();

  const written = counted({
    files: {
      "src/app/page.tsx":
        '// Alias is not followed to its file.\nexport default function Fixture() {\n  return <div className="!mt-0" />;\n}\n',
    },
    rules: { "no-important": undefined, "outtrue/no-comments": undefined },
  });

  expect(written.baseline).toStrictEqual({
    "outtrue/no-important": { "src/app/page.tsx": 1 },
    "outtrue/no-comments": { "src/app/page.tsx": 1 },
  });
});

test("gives a rule its baseline when a shared config turns it on", () => {
  const shared = { extends: [recommended], rules: {} };
  const config = withBaseline(
    { extends: [shared], rules: {} },
    { "no-important": { "src/a.tsx": 1 } },
  );

  expect(config.rules).toStrictEqual({
    "outtrue/no-important": ["error", { baseline: { "src/a.tsx": 1 } }],
  });
});

test("gives a rule turned on in an override its part of the baseline", () => {
  const config = withBaseline(
    {
      overrides: [
        {
          files: ["src/**"],
          rules: {
            "outtrue/no-important": "error",
            "outtrue/no-raw-values": ["warn", { spacing: 8 }],
          },
        },
        {
          files: ["src/legacy/**"],
          rules: { "outtrue/no-important": "off" },
        },
      ],
      rules: {},
    },
    {
      "no-important": { "src/a.tsx": 1 },
      "no-raw-values": { "src/a.tsx": 2 },
    },
  );

  expect(config.overrides).toStrictEqual([
    {
      files: ["src/**"],
      rules: {
        "outtrue/no-important": ["error", { baseline: { "src/a.tsx": 1 } }],
        "outtrue/no-raw-values": [
          "warn",
          { baseline: { "src/a.tsx": 2 }, spacing: 8 },
        ],
      },
    },
    {
      files: ["src/legacy/**"],
      rules: { "outtrue/no-important": "off" },
    },
  ]);
});

test("counts nested shared overrides without changing their scope or the preset", () => {
  const rules = { "outtrue/no-important": "error" };
  const shared = { overrides: [{ files: ["src/**"], rules }] };
  const counts = { "src/a.tsx": 1 };
  const config = withBaseline(
    { extends: [{ extends: [shared] }], rules: {} },
    { "no-important": counts },
  );
  const override = config.extends[0]?.extends[0]?.overrides[0];
  expect(override).toStrictEqual({
    files: ["src/**"],
    rules: { "outtrue/no-important": ["error", { baseline: counts }] },
  });
  expect(rules["outtrue/no-important"]).toBe("error");
  expect(config.rules).toStrictEqual({});
  expectTypeOf(override?.rules["outtrue/no-important"])
    .exclude<undefined>()
    .not.toBeString();
});

const filename = `src/${"界".repeat(60)}.tsx`;
let first: string;
let preserved: string;

beforeAll(() => {
  const directory = mkdtempSync(join(tmpdir(), "baseline-"));
  try {
    const target = join(directory, "lint", "baseline.json");
    // Make the report span multiple reads, including splits inside a character.
    const diagnostics = Array.from({ length: 4096 }, () => ({
      code: "outtrue(no-important)",
      filename,
      message: "!mt-0",
    }));
    spawnSync("node", [binary, target], {
      input: JSON.stringify({ diagnostics }),
    });
    first = readFileSync(target, "utf8");
    spawnSync("node", [binary, target], { input: "invalid" });
    preserved = readFileSync(target, "utf8");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("writes UTF-8 filenames in a new directory and preserves the baseline on invalid input", () => {
  expect(JSON.parse(first)).toStrictEqual({
    "outtrue/no-important": { [filename]: 4096 },
  });
  expect(preserved).toBe(first);
});

const unloaded: {
  eslint?: SpawnSyncReturns<string>;
  garbled?: SpawnSyncReturns<string>;
  missing?: SpawnSyncReturns<string>;
  written?: boolean;
} = {};

beforeAll(() => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "baseline-")));
  unloaded.missing = spawnSync("node", [binary, "lint/outtrue-baseline.json"], {
    cwd: directory,
    encoding: "utf8",
    input: `Failed to parse oxlint configuration file.\n\n  x Failed to load config: ${directory}/oxlint.config.ts\n  |\n  | Error [ERR_MODULE_NOT_FOUND]: Cannot find module '${directory}/lint/outtrue-baseline.json' imported from ${directory}/oxlint.config.ts\n`,
  });
  unloaded.garbled = spawnSync("node", [binary], {
    cwd: directory,
    encoding: "utf8",
    input: "Something else went wrong.\n",
  });
  unloaded.eslint = spawnSync("node", [binary, "lint/outtrue-baseline.json"], {
    cwd: directory,
    encoding: "utf8",
    input: JSON.stringify([
      {
        filePath: join(directory, "src/app/page.tsx"),
        messages: [{ message: "", ruleId: "outtrue/no-important" }],
      },
    ]),
  });
  unloaded.written = existsSync(join(directory, "lint"));
  rmSync(directory, { force: true, recursive: true });
});

test("the binary names the baseline file to create when Oxlint can't load the config", () => {
  expect(unloaded.missing?.status).toBe(1);
  expect(unloaded.missing?.stderr).toBe(
    "outtrue-baseline: Oxlint could not load its config, because lint/outtrue-baseline.json does not exist yet. Create it with {} and run the command again: mkdir -p lint && echo '{}' > lint/outtrue-baseline.json\n",
  );
  expect(unloaded.written).toBe(false);
  expect(unloaded.eslint?.status).toBe(1);
  expect(unloaded.eslint?.stderr).toBe(
    "outtrue-baseline: This is ESLint's JSON report, and outtrue-baseline reads Oxlint's, so no baseline was written. Run npx oxlint -f json . | npx outtrue-baseline lint/outtrue-baseline.json\n",
  );
  expect(unloaded.garbled?.status).toBe(1);
  expect(unloaded.garbled?.stderr).toBe(
    "outtrue-baseline: Oxlint printed no JSON report, so no baseline was written. Run it with -f json, fix what it says and run the command again. It said:\n\nSomething else went wrong.\n",
  );
});
