import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const binary = fileURLToPath(
  new URL("../../node_modules/.bin/oxlint", import.meta.url),
);

const plugin = fileURLToPath(new URL("../plugin.ts", import.meta.url));

interface Diagnostic {
  code: string;
  filename: string;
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

export function oxlint<Result>(
  { args = [], files, folders = [], rules, settings }: Fixture,
  read: (
    directory: string,
    diagnostics: Diagnostic[],
    output: { status: number | null; stderr: string },
  ) => Result,
) {
  const directory = mkdtempSync(join(tmpdir(), "outtrue-"));

  try {
    for (const folder of folders) {
      mkdirSync(join(directory, folder), { recursive: true });
    }

    for (const [path, code] of Object.entries(files)) {
      const file = join(directory, path);

      mkdirSync(dirname(file), { recursive: true });

      writeFileSync(file, code);
    }

    writeFileSync(
      join(directory, "config.json"),
      JSON.stringify({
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
    );

    const result = spawnSync(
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
      { cwd: directory, encoding: "utf8", timeout: 20_000 },
    );

    if (result.error) {
      throw result.error;
    }

    if (result.status !== 0 && result.status !== 1) {
      throw new Error(
        `Oxlint exited with status ${result.status}: ${result.stdout}${result.stderr}`,
      );
    }

    const report = JSON.parse(result.stdout) as { diagnostics: Diagnostic[] };

    return read(directory, report.diagnostics, {
      status: result.status,
      stderr: result.stderr,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export function lintBare(
  rule: string,
  {
    options,
    ...project
  }: Project & { options?: Record<string, unknown> | undefined },
) {
  return oxlint(
    { ...project, rules: { [rule]: options } },
    (_directory, diagnostics) => {
      const messages: Record<string, string[]> = Object.fromEntries(
        Object.keys(project.files).map((path) => [path, []]),
      );

      for (const { code, filename, message } of diagnostics) {
        if (code === `design-system(${rule})`) {
          (messages[filename] ??= []).push(message);
        }
      }

      return messages;
    },
  );
}

export function fixed(
  rule: string,
  code: string,
  options?: Record<string, unknown>,
) {
  const path = "src/app/page.tsx";

  return oxlint(
    { args: ["--fix"], files: { [path]: code }, rules: { [rule]: options } },
    (directory) => readFileSync(join(directory, path), "utf8"),
  );
}
