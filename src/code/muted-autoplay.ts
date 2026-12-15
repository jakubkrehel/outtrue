import { attributeName, nameOf, type Node, type Visitor } from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  tagOf,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

function enabled(attribute: Node | undefined) {
  if (!attribute) return false;
  const value = expressionOf(attribute);
  if (!value) return true;
  if (value.type === "Literal") return Boolean(value.value);
  return nameOf(value) === "undefined" ? false : undefined;
}

export const mutedAutoplay = ratcheted(
  {},
  ({ report, source }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const autoPlay =
        attributeOf(node, "autoPlay") ?? attributeOf(node, "autoplay");
      const muted = attributeOf(node, "muted");
      if (
        tagOf(node) !== "video" ||
        !autoPlay ||
        !enabled(autoPlay) ||
        hasSpread(node) ||
        enabled(muted) !== false ||
        enabled(attributeOf(node, "controls")) !== false
      ) {
        return;
      }
      const name = attributeName(autoPlay) ?? "autoPlay";
      const inline = name === "autoplay" ? "playsinline" : "playsInline";
      const written = muted && source.getText(muted);
      const fix = written ? `Replace ${written} with muted` : "Add muted";
      const extra =
        attributeOf(node, "playsInline") || attributeOf(node, "playsinline")
          ? ""
          : `, and ${written ? "add " : ""}${inline} so iOS plays it in place`;
      report({
        message: `<video ${name}> with ${written ?? "no muted"} is blocked by browsers until someone interacts with the page. ${fix}${extra}.`,
        node: autoPlay,
      });
    },
  }),
  "elements",
);
