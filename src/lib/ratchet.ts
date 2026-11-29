import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { type Node } from "./ast.ts";
import { type Directive, isDisabled } from "./directives.ts";
import { ALIAS, missingFolder } from "./paths.ts";

export interface Fixer {
  replaceTextRange: (range: [number, number], text: string) => unknown;
}

export interface Report {
  fix?: ((fixer: Fixer) => unknown) | undefined;
  message: string;
  node: Node;
}

export interface Context {
  cwd: string;
  filename: string;
  id: string;
  options: unknown[];
  settings?: Record<string, unknown>;
  sourceCode: { getDisableDirectives: () => { directives: Directive[] } };
  report: (descriptor: Report) => void;
}

type Alias = Record<string, string>;

interface Shared {
  alias?: Alias;
  functions?: string[];
  primitives?: string | string[];
}

function pathFrom(folder: string, filename: string) {
  return relative(folder, filename).split(sep).join("/");
}

const roots = new Map<string, string>();

function packageRoot(cwd: string, filename: string) {
  const start = dirname(filename);
  const inside = relative(cwd, start);

  if (inside.startsWith("..") || isAbsolute(inside)) {
    return cwd;
  }

  const visited: string[] = [];
  let found = cwd;

  for (
    let folder = start;
    folder.length > cwd.length;
    folder = dirname(folder)
  ) {
    const known = roots.get(folder);

    if (known) {
      found = known;
      break;
    }

    visited.push(folder);

    if (existsSync(join(folder, "package.json"))) {
      found = folder;
      break;
    }
  }

  for (const folder of visited) {
    roots.set(folder, found);
  }

  return found;
}

function folderOf(entry: string, alias: Alias) {
  const prefix = Object.keys(alias).find((key) => entry.startsWith(key));

  return prefix
    ? `${alias[prefix]}${entry.slice(prefix.length)}`.replace(/\/$/, "")
    : entry;
}

export type Visitor = Record<string, (node: Node) => void>;

function sharedOptions(shared: Shared, properties: Record<string, unknown>) {
  const options: Shared = {};

  if (shared.alias && "alias" in properties) {
    options.alias = shared.alias;
  }

  if (shared.functions && "functions" in properties) {
    options.functions = shared.functions;
  }

  if (shared.primitives && "primitives" in properties) {
    options.primitives = shared.primitives;
  }

  return options;
}

function shaped(
  folders: string[],
  properties: Record<string, unknown>,
): string | string[] | undefined {
  const takesOne =
    (properties["primitives"] as { type?: string } | undefined)?.type ===
    "string";

  return takesOne ? folders[0] : folders;
}

const DEFAULT_ROOT = "src/design-system";

const warned = new Map<string, string>();

function primitivesWarning(
  cwd: string,
  properties: Record<string, unknown>,
  options: Shared,
  alias: Alias,
) {
  if (!("primitives" in properties)) {
    return null;
  }
  if (!options.primitives) {
    return missingFolder(cwd, DEFAULT_ROOT, alias)
      ? `No primitives folder is set and ${DEFAULT_ROOT} does not exist, so the rules that check primitives report nothing. Set settings["design-system"].primitives to the folder that holds yours.`
      : null;
  }
  const missing = [options.primitives]
    .flat()
    .map((entry) => missingFolder(cwd, entry, alias))
    .find(Boolean);
  return missing
    ? `primitives is set to ${missing}, which does not exist, so the rules that check primitives report nothing. Point it at the folder that holds yours.`
    : null;
}

export function ratcheted<Options>(
  properties: Record<string, unknown>,
  create: (
    file: string,
    options: Options,
    report: (report: Report) => void,
    root: string,
    primitives: string[],
  ) => Visitor,
) {
  return {
    create(context: Context): Visitor {
      const shared = (context.settings?.["design-system"] ?? {}) as Shared;
      const { baseline = {}, ...options } = {
        ...sharedOptions(shared, properties),
        ...(context.options[0] as object | undefined),
      } as { baseline?: Record<string, number> } & Shared;
      const alias = options.alias ?? shared.alias ?? ALIAS;
      const foldersOf = (entries: string | string[] | undefined) =>
        [entries ?? []].flat().map((entry) => folderOf(entry, alias));

      const folders = shaped(foldersOf(options.primitives), properties);

      if (options.primitives && folders) {
        options.primitives = folders;
      }

      const root = packageRoot(context.cwd, context.filename);
      const file = pathFrom(root, context.filename);
      const counted = pathFrom(context.cwd, context.filename);
      const allowance =
        process.env["OUTTRUE_BASELINE"] === "off"
          ? 0
          : (baseline[counted] ?? 0);
      const reports: Report[] = [];

      const visitor = create(
        file,
        options as Options,
        (report) => {
          reports.push(report);
        },
        root,
        foldersOf(shared.primitives),
      );

      const warning = primitivesWarning(root, properties, options, alias);

      return {
        ...visitor,
        Program(program) {
          visitor["Program"]?.(program);

          // An editor lints in one long process, so the warning stays on the file it first landed on.
          const holder = warned.get(warning ?? "") ?? context.filename;

          if (warning && holder === context.filename) {
            warned.set(warning, holder);
            context.report({ message: warning, node: program });
          }
        },
        "Program:exit"(program) {
          visitor["Program:exit"]?.(program);

          const { directives } = context.sourceCode.getDisableDirectives();
          const silenced = reports.filter((report) =>
            isDisabled(directives, context.id, report.node),
          );
          const open = reports.length - silenced.length;

          // A silenced report still goes to Oxlint, or its comment reads as unused.
          for (const report of open > allowance ? reports : silenced) {
            context.report(report);
          }

          if (open < allowance) {
            context.report({
              message: `${counted} has ${open} of the ${allowance} violations its baseline allows. Lower the baseline to ${open} so it only shrinks.`,
              node: program,
            });
          }
        },
      };
    },
    meta: {
      fixable: "code",
      schema: [
        {
          additionalProperties: false,
          properties: {
            baseline: {
              additionalProperties: { type: "number" },
              type: "object",
            },
            ...properties,
          },
          type: "object",
        },
      ],
      type: "problem",
    },
  };
}
