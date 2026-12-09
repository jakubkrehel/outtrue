import { type Node, type Visitor } from "../lib/ast.ts";
import { folders, list } from "../lib/options.ts";
import {
  componentKey,
  isUnder,
  primitivesByName,
  TEST_FILE,
} from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const COMPONENT_FILE = /\.[jt]sx$/;

const ROUTE_FILE =
  /(?:^|\/)app\/(?:.*\/)?(?:apple-icon|default|error|forbidden|global-error|icon|layout|loading|not-found|opengraph-image|page|template|twitter-image|unauthorized)\.[jt]sx$/;

export const noDuplicatePrimitives = ratcheted(
  { allow: list([]), primitives: folders("design-system") },
  ({
    file,
    options: { allow, primitives },
    project: { root: cwd },
    report,
  }): Visitor => {
    if (
      !COMPONENT_FILE.test(file) ||
      TEST_FILE.test(file) ||
      ROUTE_FILE.test(file) ||
      isUnder(file, primitives)
    ) {
      return {};
    }
    const key = componentKey(file);
    const primitive = primitivesByName(cwd, primitives).get(key);
    if (!primitive || allow.includes(key)) {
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
