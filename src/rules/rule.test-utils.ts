import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { expect } from "vitest";

const binary = fileURLToPath(
  new URL("../../node_modules/.bin/oxlint", import.meta.url),
);

const eslintBinary = fileURLToPath(
  new URL("../../node_modules/.bin/eslint", import.meta.url),
);

const plugin = fileURLToPath(new URL("../plugin.ts", import.meta.url));

const parser = pathToFileURL(
  createRequire(import.meta.url).resolve("@typescript-eslint/parser"),
).href;

interface Diagnostic {
  code: string;
  filename: string;
  labels: { span: { column: number; line: number } }[];
  message: string;
}

export function lint(
  rule: string,
  files: Record<string, string>,
  options?: Record<string, unknown>,
  settings?: Record<string, unknown>,
) {
  const configured = [options?.["primitives"], settings?.["primitives"]]
    .flat()
    .filter(
      (entry): entry is string =>
        typeof entry === "string" && !entry.startsWith("@"),
    );

  return lintBare(rule, {
    files,
    folders: ["src/design-system/components", ...configured],
    options,
    settings,
  });
}

interface Project {
  files: Record<string, string>;
  folders?: string[];
  settings?: Record<string, unknown> | undefined;
}

interface Fixture extends Project {
  args?: string[];
  rules: Record<string, unknown>;
}

type Read<Result> = (
  directory: string,
  diagnostics: Diagnostic[],
  output: { status: number | null; stderr: string },
) => Result;

function run<Result>(
  linter: string,
  { files, folders = [] }: Project,
  config: Record<string, string>,
  command: [string, string[]],
  read: (
    directory: string,
    output: { status: number | null; stderr: string; stdout: string },
  ) => Result,
) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "outtrue-")));

  try {
    for (const folder of folders) {
      mkdirSync(join(directory, folder), { recursive: true });
    }

    for (const [path, code] of Object.entries({ ...files, ...config })) {
      const file = join(directory, path);

      mkdirSync(dirname(file), { recursive: true });

      writeFileSync(file, code);
    }

    const result = spawnSync(...command, {
      cwd: directory,
      encoding: "utf8",
      timeout: 20_000,
    });

    if (result.error) {
      throw result.error;
    }

    if (result.status !== 0 && result.status !== 1) {
      throw new Error(
        `${linter} exited with status ${result.status}: ${result.stdout}${result.stderr}`,
      );
    }

    return read(directory, result);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export function oxlint<Result>(
  { args = [], rules, settings, ...project }: Fixture,
  read: Read<Result>,
) {
  return run(
    "Oxlint",
    project,
    {
      "config.json": JSON.stringify({
        categories: { correctness: "off" },
        jsPlugins: [{ name: "design-system", specifier: plugin }],
        rules: Object.fromEntries(
          Object.entries(rules).map(([rule, options]) => [
            `design-system/${rule}`,
            options ? ["error", options] : "error",
          ]),
        ),
        settings: settings ? { "design-system": settings } : undefined,
      }),
    },
    [
      binary,
      [
        "--config",
        "config.json",
        "--threads",
        "1",
        "--format",
        "json",
        ...args,
        ".",
      ],
    ],
    (directory, { status, stderr, stdout }) => {
      const report = JSON.parse(stdout) as { diagnostics: Diagnostic[] };

      return read(directory, report.diagnostics, { status, stderr });
    },
  );
}

interface Linted {
  filePath: string;
  messages: {
    column: number;
    line: number;
    message: string;
    ruleId: string | null;
  }[];
}

export function eslint<Result>(
  { args = [], rules, settings, ...project }: Fixture,
  read: Read<Result>,
) {
  const config = {
    rules: Object.fromEntries(
      Object.entries(rules).map(([rule, options]) => [
        `design-system/${rule}`,
        options ? ["error", options] : "error",
      ]),
    ),
    settings: settings ? { "design-system": settings } : {},
  };

  return run(
    "ESLint",
    project,
    {
      "eslint.config.mjs": `import parser from ${JSON.stringify(parser)};
import plugin from ${JSON.stringify(pathToFileURL(plugin).href)};

export default [
  { ignores: ["eslint.config.mjs"] },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    languageOptions: {
      parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    plugins: { "design-system": plugin },
    ...${JSON.stringify(config)},
  },
];
`,
    },
    [eslintBinary, ["--format", "json", ...args, "."]],
    (directory, { status, stderr, stdout }) => {
      const diagnostics = (JSON.parse(stdout) as Linted[]).flatMap(
        ({ filePath, messages }) =>
          messages.map(({ column, line, message, ruleId }) => {
            if (ruleId === null) {
              throw new Error(`ESLint could not lint ${filePath}: ${message}`);
            }

            return {
              code: ruleId.replace(/^(.+)\/(.+)$/, "$1($2)"),
              filename: relative(directory, filePath).split(sep).join("/"),
              labels: [{ span: { column, line } }],
              message,
            };
          }),
      );

      return read(directory, diagnostics, { status, stderr });
    },
  );
}

export function both<Result>(fixture: Fixture, read: Read<Result>) {
  const result = oxlint(fixture, read);

  expect(eslint(fixture, read), "ESLint and Oxlint disagree").toStrictEqual(
    result,
  );

  return result;
}

export function lintBare(
  rule: string,
  {
    options,
    ...project
  }: Project & { options?: Record<string, unknown> | undefined },
) {
  const fixture = { ...project, rules: { [rule]: options } };
  const read: Read<Diagnostic[]> = (_directory, diagnostics) =>
    diagnostics.filter(({ code }) => code === `design-system(${rule})`);
  const reports = oxlint(fixture, read);
  const placed = (diagnostics: Diagnostic[]) =>
    diagnostics
      .map(({ filename, labels, message }) => {
        const { column, line } = labels[0]?.span ?? {};

        return `${filename}:${line}:${column} ${message}`;
      })
      .toSorted();

  expect(
    placed(eslint(fixture, read)),
    "ESLint and Oxlint disagree",
  ).toStrictEqual(placed(reports));

  const messages: Record<string, string[]> = Object.fromEntries(
    Object.keys(project.files).map((path) => [path, []]),
  );

  for (const { filename, message } of reports) {
    (messages[filename] ??= []).push(message);
  }

  return messages;
}

export function fixed(
  rule: string,
  code: string,
  options?: Record<string, unknown>,
) {
  const path = "src/app/page.tsx";

  return both(
    { args: ["--fix"], files: { [path]: code }, rules: { [rule]: options } },
    (directory) => readFileSync(join(directory, path), "utf8"),
  );
}
