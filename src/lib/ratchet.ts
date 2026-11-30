import { type Node } from "./ast.ts";
import { type Directive, isDisabled } from "./directives.ts";
import {
  ALIAS,
  type Alias,
  anchorsOf,
  folderOf,
  missingAlias,
  missingFolder,
  packageRoot,
  pathFrom,
  sourceFolder,
} from "./paths.ts";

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

interface Shared {
  alias?: Alias;
  functions?: string[];
  primitives?: string | string[];
}

export interface Project {
  alias: Alias;
  localFolder: (entry: string) => string;
  root: string;
  source: (folder: string) => string;
}

export type Visitor = Record<string, (node: Node) => void>;

const DESIGN_SYSTEM = "design-system";

const said = new Set<string>();

function sayOnce(notice: string) {
  if (!said.has(notice)) {
    said.add(notice);
    console.warn(`outtrue: ${notice}`);
  }
}

function resolve(context: Context, home: string | undefined) {
  const {
    baseline = {},
    primitives,
    ...given
  } = {
    ...(context.settings?.["design-system"] as Shared | undefined),
    ...(context.options[0] as object | undefined),
  } as { baseline?: Record<string, number> } & Shared;
  const alias = given.alias ?? ALIAS;
  const source = (folder: string) => sourceFolder(folder, alias);
  const written = [primitives ?? []]
    .flat()
    .map((entry) => folderOf(entry, alias));
  const root = packageRoot(
    context.cwd,
    context.filename,
    anchorsOf([source(DESIGN_SYSTEM), ...Object.values(alias), ...written]),
  );
  const nested = pathFrom(context.cwd, root);
  const local = (folder: string) => {
    if (!(nested && folder.startsWith(`${nested}/`))) {
      return folder;
    }
    const inside = folder.slice(nested.length + 1);
    sayOnce(
      `${folder} is written from the repo root, which is deprecated. Folders are read from the nearest package.json, here ${nested}, so write ${inside}.`,
    );
    return inside;
  };
  const configured = primitives === undefined ? undefined : written.map(local);
  const filled =
    configured ?? (home === undefined ? undefined : [source(home)]);

  return {
    baseline,
    configured,
    nested,
    options: { ...given, ...(filled && { primitives: filled }) },
    project: {
      alias,
      localFolder: (entry: string) => local(folderOf(entry, alias)),
      root,
      source,
    },
  };
}

const warned = new Map<string, { file: string; rule: string }>();

function aliasHint(cwd: string, folder: string, alias: Alias) {
  const [prefix, target] = missingAlias(cwd, folder, alias) ?? [];
  return prefix
    ? ` ${prefix} is read as ${target}, which does not exist either. When the code sits at the root, set settings["design-system"].alias to { "${prefix}": "" }.`
    : "";
}

function primitivesWarning(
  cwd: string,
  folders: string[] | undefined,
  fallback: string,
  alias: Alias,
) {
  if (!folders) {
    return missingFolder(cwd, fallback, alias)
      ? `No primitives folder is set and ${fallback} does not exist, so the rules that check primitives report nothing. Set settings["design-system"].primitives to the folder that holds yours.${aliasHint(cwd, fallback, alias)}`
      : null;
  }
  const missing = folders
    .map((folder) => missingFolder(cwd, folder, alias))
    .find(Boolean);
  return missing
    ? `primitives is set to ${missing}, which does not exist, so the rules that check primitives report nothing. Point it at the folder that holds yours.${aliasHint(cwd, missing, alias)}`
    : null;
}

export function ratcheted<Options>(
  properties: Record<string, unknown>,
  create: (
    file: string,
    options: Options,
    report: (report: Report) => void,
    project: Project,
  ) => Visitor,
  defaults?: { primitives: string },
) {
  return {
    create(context: Context): Visitor {
      const { baseline, configured, nested, options, project } = resolve(
        context,
        defaults?.primitives,
      );

      const file = pathFrom(project.root, context.filename);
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
        project,
      );

      const warning =
        defaults && nested === ""
          ? primitivesWarning(
              project.root,
              configured,
              project.source(DESIGN_SYSTEM),
              project.alias,
            )
          : null;

      return {
        ...visitor,
        Program(program) {
          visitor["Program"]?.(program);

          if (!warning) {
            return;
          }

          // An editor lints in one long process, so the warning stays on the file and rule it first landed on.
          const holder = warned.get(warning) ?? {
            file: context.filename,
            rule: context.id,
          };

          warned.set(warning, holder);

          if (holder.file === context.filename && holder.rule === context.id) {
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
            ...(defaults && {
              primitives: { items: { type: "string" }, type: "array" },
            }),
            ...properties,
          },
          type: "object",
        },
      ],
      type: "problem",
    },
  };
}
