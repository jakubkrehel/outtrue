import type { Rule } from "eslint";
import { statSync } from "node:fs";
import { join } from "node:path";

import { type Node, type Report, type Visitor } from "./ast.ts";
import { silencer, type Source } from "./directives.ts";
import {
  described,
  fits,
  folders,
  type Options,
  type Schema,
  type Shape,
} from "./options.ts";
import {
  ALIAS,
  type Alias,
  anchorsOf,
  folderOf,
  HOME,
  packageRoot,
  pathFrom,
  type Project,
  sourceFolder,
  TEST_FILE,
} from "./paths.ts";
import { primitivesWarning } from "./primitives-warning.ts";
import { templateVisitor } from "./template.ts";

export interface Context extends Source {
  cwd: string;
  filename: string;
  options: unknown[];
  settings?: Record<string, unknown>;
  report: (descriptor: Report) => void;
}

type Host = Omit<Context, "sourceCode"> & { sourceCode: object };

interface Written {
  alias?: Alias;
  baseline?: Record<string, number>;
  primitives?: string | string[];
  [option: string]: unknown;
}

const said = new Set<string>();

function sayOnce(notice: string) {
  if (!said.has(notice)) {
    said.add(notice);
    console.warn(`outtrue: ${notice}`);
  }
}

const SHARED: Record<string, Schema> = {
  alias: { additionalProperties: { type: "string" }, type: "object" },
  baseline: { additionalProperties: { type: "number" }, type: "object" },
  primitives: folders(HOME).schema,
};

const SETTINGS = new Set([
  "alias",
  "functions",
  "primitives",
  "spacing",
  "terms",
  "theme",
]);

function settingsOf(context: Context, shape: Shape): Written {
  const shared = context.settings?.["outtrue"];
  if (typeof shared !== "object" || shared === null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(shared).filter(([name, value]) => {
      if (!SETTINGS.has(name)) {
        sayOnce(
          `settings["outtrue"].${name} is not a shared setting, so it is left out. Set it in the options of the rule that takes it.`,
        );
        return false;
      }
      const schema = shape[name]?.schema ?? SHARED[name];
      if (schema === undefined || fits(value, schema)) {
        return true;
      }
      const wanted = described(schema);
      const fix =
        typeof value === "string" && fits([value], schema)
          ? `Write [${JSON.stringify(value)}].`
          : `Write ${wanted}.`;
      sayOnce(
        `settings["outtrue"].${name} is ${JSON.stringify(value)}, which is not ${wanted}, so it is left out. ${fix}`,
      );
      return false;
    }),
  );
}

function resolve(context: Context, shape: Shape) {
  const given: Written = {
    ...settingsOf(context, shape),
    ...(context.options[0] as Written | undefined),
  };
  const alias = Object.fromEntries(
    Object.entries(given.alias ?? ALIAS).map(([prefix, folder]) => [
      prefix,
      folder.replace(/^\.\//, ""),
    ]),
  );
  const source = (folder: string) => sourceFolder(folder, alias);
  const written = [given.primitives ?? []]
    .flat()
    .map((entry) => folderOf(entry, alias));
  const root = packageRoot(
    context.cwd,
    context.filename,
    anchorsOf([source(HOME), ...Object.values(alias), ...written]),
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
  const primitives =
    given.primitives === undefined ? undefined : written.map(local);
  const home = shape["primitives"]?.home;
  const defaultFolders = (folder: string) => {
    const path = source(folder);
    // Some rules only exclude primitives, so an absent folder means an empty list.
    return statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory()
      ? [path]
      : [];
  };

  return {
    baseline: given.baseline ?? {},
    nested,
    options: {
      ...Object.fromEntries(
        Object.entries(shape).map(([name, { fallback }]) => [
          name,
          given[name] ?? fallback,
        ]),
      ),
      ...(home !== undefined && {
        primitives: primitives ?? defaultFolders(home),
      }),
    },
    project: {
      alias,
      localFolder: (entry: string) => local(folderOf(entry, alias)),
      primitives,
      root,
      source,
    } satisfies Project,
  };
}

function fromTop(node: Node): Node {
  if (node.type !== "Program" || !node.range || !node.loc) {
    return node;
  }

  const [start, end] = node.range;

  return start === 0
    ? node
    : {
        ...node,
        loc: { end: node.loc.end, start: { column: 0, line: 1 } },
        range: [0, end],
      };
}

export function ratcheted<Given extends Shape>(
  shape: Given,
  create: (rule: {
    file: string;
    isTest: boolean;
    options: Options<Given>;
    project: Project;
    report: (report: Report) => void;
    source: Context["sourceCode"];
  }) => Visitor,
  markup?: "classes" | "elements",
) {
  return {
    create(host: Host): Visitor {
      const context = host as Context;
      const { baseline, nested, options, project } = resolve(context, shape);

      const counted = pathFrom(context.cwd, context.filename);
      const allowance =
        process.env["OUTTRUE_BASELINE"] === "off"
          ? 0
          : (baseline[counted] ?? 0);
      const reports: Report[] = [];
      // A shared constant can produce the same diagnostic at several use sites.
      const messages = new WeakMap<Node, Set<string>>();

      const handlers = create({
        file: pathFrom(project.root, context.filename),
        isTest: TEST_FILE.test(counted),
        options: options as Options<Given>,
        project,
        report(report) {
          const seen = messages.get(report.node) ?? new Set<string>();
          if (seen.has(report.message)) return;
          seen.add(report.message);
          messages.set(report.node, seen);
          reports.push({ ...report, node: fromTop(report.node) });
        },
        source: context.sourceCode,
      });

      const visitor = markup
        ? templateVisitor(handlers, context.sourceCode, markup)
        : handlers;
      return {
        ...visitor,
        Program(program) {
          visitor["Program"]?.(program);

          const warning =
            shape["primitives"]?.home !== undefined && nested === ""
              ? primitivesWarning(
                  project,
                  program,
                  `${context.filename}\n${context.id}`,
                )
              : null;

          if (warning) {
            context.report({ message: warning, node: fromTop(program) });
          }
        },
        "Program:exit"(program) {
          visitor["Program:exit"]?.(program);

          const isSilenced = silencer(context);
          const silenced = reports.filter(({ node }) => isSilenced(node));
          const open = reports.length - silenced.length;

          // A silenced report still goes to Oxlint, or its comment reads as unused.
          for (const report of open > allowance ? reports : silenced) {
            context.report(report);
          }

          if (open < allowance) {
            context.report({
              message: `${counted} has ${open} of the ${allowance} violations its baseline allows. Lower the baseline to ${open} so it only shrinks.`,
              node: fromTop(program),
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
            alias: SHARED["alias"],
            baseline: SHARED["baseline"],
            ...Object.fromEntries(
              Object.entries(shape).map(([name, { schema }]) => [name, schema]),
            ),
          },
          type: "object",
        },
      ],
      type: "problem",
    } satisfies Rule.RuleMetaData,
  };
}
