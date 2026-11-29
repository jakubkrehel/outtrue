import { type Node } from "./ast.ts";
import { type Directive, isDisabled } from "./directives.ts";
import {
  ALIAS,
  type Alias,
  anchorsOf,
  designSystem,
  folderOf,
  missingFolder,
  packageRoot,
  pathFrom,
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
  components: string;
  designSystem: string;
  folder: (entry: string) => string;
  root: string;
}

export type Visitor = Record<string, (node: Node) => void>;

function resolve(context: Context) {
  const {
    baseline = {},
    primitives,
    ...given
  } = {
    ...(context.settings?.["design-system"] as Shared | undefined),
    ...(context.options[0] as object | undefined),
  } as { baseline?: Record<string, number> } & Shared;
  const alias = given.alias ?? ALIAS;
  const entries = [primitives ?? []].flat();
  const root = packageRoot(
    context.cwd,
    context.filename,
    anchorsOf([
      designSystem(alias),
      ...Object.values(alias),
      ...entries.map((entry) => folderOf(entry, alias)),
    ]),
  );
  const nested = pathFrom(context.cwd, root);
  const deprecated = new Set<string>();
  // 0.2 read folders from where Oxlint runs, so one written that way still resolves.
  const folder = (entry: string) => {
    const written = folderOf(entry, alias);
    if (!(nested && written.startsWith(`${nested}/`))) {
      return written;
    }
    const local = written.slice(nested.length + 1);
    deprecated.add(
      `${written} is written from the repo root, which is deprecated. Folders are read from the nearest package.json, here ${nested}, so write ${local}.`,
    );
    return local;
  };
  const folders = primitives === undefined ? undefined : entries.map(folder);
  const system = designSystem(alias);

  return {
    baseline,
    deprecated,
    options: { ...given, ...(folders && { primitives: folders }) },
    project: {
      alias,
      components: `${system}/components`,
      designSystem: system,
      folder,
      root,
    },
  };
}

const warned = new Map<string, { file: string; rule: string }>();

const said = new Set<string>();

function primitivesWarning(
  cwd: string,
  folders: string[] | undefined,
  fallback: string,
) {
  if (!folders) {
    return missingFolder(cwd, fallback)
      ? `No primitives folder is set and ${fallback} does not exist, so the rules that check primitives report nothing. Set settings["design-system"].primitives to the folder that holds yours.`
      : null;
  }
  const missing = folders
    .map((folder) => missingFolder(cwd, folder))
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
    project: Project,
  ) => Visitor,
) {
  return {
    create(context: Context): Visitor {
      const takesPrimitives = "primitives" in properties;
      const { baseline, deprecated, options, project } = resolve(context);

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

      // Oxlint gives a report the rule's severity, so the deprecation goes to stderr and never fails a run.
      for (const notice of deprecated) {
        if (!said.has(notice)) {
          said.add(notice);
          console.warn(`outtrue: ${notice}`);
        }
      }

      // A package of a monorepo that has no primitives folder is not a mistake.
      const warning =
        takesPrimitives && file === counted
          ? primitivesWarning(
              project.root,
              options.primitives,
              project.designSystem,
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
            ...properties,
          },
          type: "object",
        },
      ],
      type: "problem",
    },
  };
}
