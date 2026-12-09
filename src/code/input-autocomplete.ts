import { type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const TOKENS: Record<string, string> = {
  email: 'Add autoComplete="email"',
  password:
    'Add autoComplete="current-password" to sign in, or "new-password" to set one',
  tel: 'Add autoComplete="tel"',
};

export const inputAutocomplete = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      const type = textOf(attributeOf(node, "type")) ?? "";
      const fix = Object.hasOwn(TOKENS, type) ? TOKENS[type] : undefined;
      if (
        tagOf(node) !== "input" ||
        !fix ||
        hasSpread(node) ||
        attributeOf(node, "autoComplete") ||
        attributeOf(node, "autocomplete")
      ) {
        return;
      }
      report({
        message: `<input type="${type}"> has no autoComplete, so the browser and password managers can't fill it. ${fix}.`,
        node,
      });
    },
  }),
);
