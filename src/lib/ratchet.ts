import { type Node } from "./ast.ts";
import { type Directive, isDisabled } from "./directives.ts";
import {
  ALIAS,
  type Alias,
  DESIGN_SYSTEM,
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
  const folders =
    primitives === undefined
      ? undefined
      : [primitives].flat().map((entry) => folderOf(entry, alias));

  return {
    baseline,
    options: { ...given, ...(folders && { primitives: folders }) },
    project: { alias, root: packageRoot(context.cwd, context.filename) },
  };
}

const warned = new Map<string, { file: string; rule: string }>();

function primitivesWarning(cwd: string, folders: string[] | undefined) {
  if (!folders) {
    return missingFolder(cwd, DESIGN_SYSTEM)
      ? `No primitives folder is set and ${DESIGN_SYSTEM} does not exist, so the rules that check primitives report nothing. Set settings["design-system"].primitives to the folder that holds yours.`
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
      const { baseline, options, project } = resolve(context);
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
        "primitives" in properties
          ? primitivesWarning(project.root, options.primitives)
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
