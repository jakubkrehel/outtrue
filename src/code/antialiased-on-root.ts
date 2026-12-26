import {
  elementName,
  elementOf,
  nameOf,
  type Node,
  type Report,
  type Visitor,
} from "../lib/ast.ts";
import { isShadowed } from "../lib/bindings.ts";
import { CLASS_FUNCTIONS, classAttribute, utilityOf } from "../lib/classes.ts";
import {
  describe,
  keyOf,
  styleKey,
  tagOf,
  writtenClasses,
} from "../lib/elements.ts";
import { sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ROOTS = new Set(["body", "html"]);

const ROOT_COMPONENTS: Record<string, string[]> = {
  "@react-email/body": ["Body"],
  "@react-email/components": ["Body", "Html"],
  "@react-email/html": ["Html"],
  "next/document": ["Html"],
};

const SMOOTHING = new Set(["MozOsxFontSmoothing", "WebkitFontSmoothing"]);

export const antialiasedOnRoot = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ isTest, options: { functions }, report }): Visitor => {
    if (isTest) {
      return {};
    }
    const roots = new Set<string>();
    const found: Report[] = [];
    let compared = false;
    return {
      Program(program: Node) {
        for (const node of program.body ?? []) {
          if (node.type !== "ImportDeclaration") continue;
          const source = sourceOf(node) ?? "";
          if (!Object.hasOwn(ROOT_COMPONENTS, source)) continue;
          const named = ROOT_COMPONENTS[source] ?? [];
          for (const specifier of node.specifiers ?? []) {
            if (named.includes(nameOf(specifier.imported) ?? "")) {
              roots.add(nameOf(specifier.local) ?? "");
            }
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const classes = writtenClasses(node, functions) ?? [];
        const token = classes.find(
          (candidate) => utilityOf(candidate) === "antialiased",
        );
        const element = elementOf(node);
        const name = elementName(element);
        const holder = node.parent?.parent?.openingElement;
        compared ||= classes.some(
          (candidate) => utilityOf(candidate) === "subpixel-antialiased",
        );
        if (
          token &&
          name &&
          !ROOTS.has(tagOf(node) ?? "") &&
          (!roots.has(name) || (element && isShadowed(element))) &&
          !(holder && tagOf(holder) === "html")
        ) {
          found.push({
            message: `${token} on ${describe(node)} smooths this element only, so the text beside it renders heavier. Set antialiased once on <html> or <body> and remove it here.`,
            node: classAttribute(node) ?? node,
          });
        }
      },
      Property(node: Node) {
        compared ||= SMOOTHING.has(styleKey(keyOf(node) ?? ""));
      },
      "Program:exit"() {
        if (!compared) {
          for (const each of found) {
            report(each);
          }
        }
      },
    };
  },
);
