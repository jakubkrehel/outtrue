import { attributeName, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, hasSpread, isOn, tagOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const mutedAutoplay = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const autoPlay =
      attributeOf(node, "autoPlay") ?? attributeOf(node, "autoplay");
    if (
      tagOf(node) !== "video" ||
      !autoPlay ||
      !isOn(autoPlay) ||
      hasSpread(node) ||
      attributeOf(node, "muted") ||
      isOn(attributeOf(node, "controls"))
    ) {
      return;
    }
    const name = attributeName(autoPlay) ?? "autoPlay";
    const inline = name === "autoplay" ? "playsinline" : "playsInline";
    const fix =
      attributeOf(node, "playsInline") || attributeOf(node, "playsinline")
        ? "Add muted."
        : `Add muted, and ${inline} so iOS plays it in place.`;
    report({
      message: `<video ${name}> with no muted is blocked by browsers until someone interacts with the page. ${fix}`,
      node: autoPlay,
    });
  },
}));
