import { type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, isOn, tagOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const mutedAutoplay = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      const autoPlay = attributeOf(node, "autoPlay");
      if (
        tagOf(node) !== "video" ||
        !autoPlay ||
        !isOn(autoPlay) ||
        hasSpread(node) ||
        attributeOf(node, "muted")
      ) {
        return;
      }
      report({
        message:
          "<video autoPlay> with no muted is blocked by browsers until someone interacts with the page. Add muted, and playsInline so iOS plays it in place.",
        node: autoPlay,
      });
    },
  }),
);
