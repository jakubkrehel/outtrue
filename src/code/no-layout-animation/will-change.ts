import { type Node, unwrapped, valueNode } from "../../lib/ast.ts";
import { objectOf } from "../../lib/bindings.ts";
import { expressionOf, keyOf } from "../../lib/elements.ts";
import { literalText } from "../../lib/motion-targets.ts";
import { sentence } from "../../lib/messages.ts";
import type { Context } from "../../lib/ratchet.ts";
import { PROPERTIES } from "./properties.ts";

const NEVER_COMPOSITED = new Set([
  ...Object.keys(PROPERTIES),
  "background",
  "background-color",
  "background-image",
  "background-position",
  "background-size",
  "block-size",
  "border",
  "border-color",
  "border-radius",
  "border-width",
  "box-shadow",
  "color",
  "fill",
  "flex",
  "flex-basis",
  "flex-grow",
  "flex-shrink",
  "font-size",
  "font-weight",
  "grid-template-columns",
  "grid-template-rows",
  "height",
  "inline-size",
  "letter-spacing",
  "line-height",
  "outline",
  "outline-color",
  "outline-offset",
  "outline-width",
  "stroke",
  "stroke-dasharray",
  "stroke-dashoffset",
  "text-decoration-color",
  "text-shadow",
  "width",
]);

export function willChangeCheck(
  report: Context["report"],
  source: Context["sourceCode"],
) {
  const reported = new Set<Node>();
  const promotes = (
    node: Node,
    written: string,
    entries: string[],
    write: (kept: string[]) => string,
  ) => {
    const kept = entries.filter(
      (entry) => entry !== "all" && !NEVER_COMPOSITED.has(entry),
    );
    if (entries.includes("all")) {
      report({
        message: `${written} names all, which will-change does not accept, so the browser drops the whole declaration. ${
          kept.length > 0
            ? `Write ${write(kept)}.`
            : `Name the property that animates, as in ${write(["transform"])}.`
        }`,
        node,
      });
      return;
    }
    const dropped = entries.filter((entry) => NEVER_COMPOSITED.has(entry));
    if (dropped.length === 0) {
      return;
    }
    report({
      message: `${written} names ${sentence(dropped)}, which never ${dropped.length > 1 ? "animate" : "animates"} on the compositor, so the hint cannot help. ${
        kept.length > 0
          ? `Write ${write(kept)}.`
          : "Name transform, opacity or filter instead, or remove it."
      }`,
      node,
    });
  };

  const willChange = (attribute: Node) => {
    const style = objectOf(expressionOf(attribute));
    for (const property of style?.properties ?? []) {
      const written = literalText(unwrapped(valueNode(property)));
      if (
        keyOf(property) !== "willChange" ||
        typeof written !== "string" ||
        reported.has(property)
      ) {
        continue;
      }
      reported.add(property);
      const entries = written.split(",").map((entry) => entry.trim());
      if (entries.every((entry) => /^-{0,2}[a-z][a-z-]*$/.test(entry))) {
        promotes(
          property,
          source.getText(property),
          entries,
          (kept) => `willChange: "${kept.join(", ")}"`,
        );
      }
    }
  };

  return { promotes, willChange };
}
