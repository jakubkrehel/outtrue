import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { type Node, type Visitor } from "../lib/ast.ts";
import { readFresh } from "../lib/files.ts";
import { folders, list } from "../lib/options.ts";
import {
  componentKey,
  EXPORTS_COMPONENT,
  ICON_FOLDER,
  isUnder,
  primitiveFiles,
  sameFramework,
  TEST_FILE,
} from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const COMPONENT_FILE = /\.[jt]sx$/;

const ROUTE_FILE =
  /(?:^|\/)app\/(?:.*\/)?(?:apple-icon|default|error|forbidden|global-error|icon|layout|loading|not-found|opengraph-image|page|template|twitter-image|unauthorized)\.[jt]sx$/;

const ROUTE_SEGMENT = /^(?:layout|page)\.(?:[jt]sx?|mdx?)$/;

function holdsRoute(folder: string) {
  return (
    existsSync(folder) &&
    readdirSync(folder).some((entry) => ROUTE_SEGMENT.test(entry))
  );
}

function besideRoute(root: string, file: string) {
  const segments = file.split("/").slice(0, -1);
  const app = segments.indexOf("app");
  if (app === -1) {
    return false;
  }
  const ends = [segments.length];
  for (let end = app + 2; end < segments.length; end++) {
    ends.push(end);
  }
  return ends.some((end) => holdsRoute(join(root, ...segments.slice(0, end))));
}

const grouped = new WeakMap<string[], Map<string, string[]>>();

function primitivesNamed(files: string[]) {
  const known = grouped.get(files);
  if (known) {
    return known;
  }
  const names = new Map<string, string[]>();
  for (const file of files) {
    const key = componentKey(file);
    if (!TEST_FILE.test(file) && key !== "index") {
      names.set(key, [...(names.get(key) ?? []), file]);
    }
  }
  grouped.set(files, names);
  return names;
}

export const noDuplicatePrimitives = ratcheted(
  { allow: list([]), primitives: folders("design-system") },
  ({
    file,
    isTest,
    options: { allow, primitives },
    project: { root: cwd },
    report,
  }): Visitor => {
    if (
      !COMPONENT_FILE.test(file) ||
      isTest ||
      ROUTE_FILE.test(file) ||
      isUnder(file, primitives)
    ) {
      return {};
    }
    const isComponent = (candidate: string) =>
      COMPONENT_FILE.test(candidate) ||
      EXPORTS_COMPONENT.test(readFresh(join(cwd, candidate)) ?? "");
    const key = componentKey(file);
    const primitive = primitivesNamed(primitiveFiles(cwd, primitives))
      .get(key)
      ?.find(
        (candidate) =>
          sameFramework(file, candidate) &&
          ICON_FOLDER.test(candidate) === ICON_FOLDER.test(file) &&
          isComponent(candidate),
      );
    if (!primitive || allow.includes(key) || besideRoute(cwd, file)) {
      return {};
    }
    return {
      Program(program: Node) {
        report({
          message: `${file} has the same name as the primitive in ${primitive}. Use the primitive, or name this file for what it adds.`,
          node: program,
        });
      },
    };
  },
);
