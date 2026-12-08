import { elementOf, nameOf, type Node, rootOf, valueNode } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, moduleConstants, utilityOf } from "../lib/classes.ts";
import {
  attributeOf,
  expressionOf,
  keyOf,
  tagOf,
  writtenClasses,
} from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const MOTION = new Set(["m", "motion"]);

const FIELDS = new Set(["input", "select", "textarea"]);

const CLIPS = /^(?:overflow-(?:x-)?(?:clip|hidden)|truncate|line-clamp-.+)$/;

const ONE_LINE =
  /^(?:whitespace-(?:nowrap|pre)|text-nowrap|truncate|line-clamp-.+)$/;

export const completeTruncation = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const classes = writtenClasses(node, constants, functions);
        if (!classes) {
          return;
        }
        const utilities = classes.map(utilityOf);
        const element = elementOf(node);
        const tag =
          tagOf(node) ??
          (MOTION.has(rootOf(element) ?? "")
            ? nameOf(element?.property)
            : null);
        const ellipsis = classes.find(
          (token) => utilityOf(token) === "text-ellipsis",
        );
        const missing = [
          utilities.some((utility) => CLIPS.test(utility))
            ? ""
            : "overflow-hidden",
          utilities.some((utility) => ONE_LINE.test(utility))
            ? ""
            : "whitespace-nowrap",
        ].filter(Boolean);
        if (ellipsis && tag && !FIELDS.has(tag) && missing.length > 0) {
          report({
            message: `${ellipsis} draws no ellipsis without ${missing.join(" and ")}. Write truncate, which sets all three.`,
            node,
          });
        }
        const style = expressionOf(attributeOf(node, "style"));
        const properties =
          style?.type === "ObjectExpression" ? (style.properties ?? []) : [];
        const keys = new Set(properties.map(keyOf));
        const clamp = properties.find(
          (property) => keyOf(property) === "WebkitLineClamp",
        );
        if (
          !clamp ||
          keys.has(null) ||
          keys.has("display") ||
          utilities.some(
            (utility) =>
              utility.startsWith("line-clamp-") ||
              utility.includes("-webkit-box"),
          )
        ) {
          return;
        }
        const lines = valueNode(clamp)?.value;
        report({
          message: `WebkitLineClamp only clamps a box that also has display: -webkit-box, a vertical box-orient and overflow: hidden. Write the line-clamp-${typeof lines === "number" ? lines : "3"} class, which sets all four.`,
          node: clamp,
        });
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
