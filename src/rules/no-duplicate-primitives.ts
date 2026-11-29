import { type Node } from "../lib/ast.ts";
import { componentKey, isUnder, primitivesByName } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const COMPONENT_FILE = /(?<!\.(?:test|spec|stories))\.[jt]sx$/;

const ROUTE_FILE =
  /(?:^|\/)app\/(?:.*\/)?(?:apple-icon|default|error|forbidden|global-error|icon|layout|loading|not-found|opengraph-image|page|template|twitter-image|unauthorized)\.[jt]sx$/;

export const noDuplicatePrimitives = ratcheted<{
  allow?: string[];
  primitives?: string[];
}>(
  {
    allow: { items: { type: "string" }, type: "array" },
    primitives: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    { allow = [], primitives: configured },
    report,
    { designSystem, root: cwd },
  ): Visitor => {
    const primitives = configured ?? [designSystem];
    if (
      !COMPONENT_FILE.test(file) ||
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
