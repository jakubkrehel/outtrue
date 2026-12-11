import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  FUNCTIONS,
  nameOf,
  type Node,
  stringOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  FIELDS,
  hasSpread,
  hostTag,
  isNamed,
  keyOf,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ID_LIKE = /^(?:id|name)$|[a-z]I[dD]$/;

const FIELD_LIKE =
  /(?:Autocomplete|AutoComplete|Checkbox|CheckBox|Combobox|ComboBox|Dropzone|DropZone|Editor|Field|Input|Picker|Radio|Select|Slider|Switch|Textarea|TextArea|Upload|Uploader)$/;

const UNLABELED_INPUTS = new Set([
  "button",
  "hidden",
  "image",
  "reset",
  "submit",
]);

const PASSING = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
]);

interface Label {
  attribute: Node;
  opening: Node;
  target: string;
}

interface Field {
  id: Node | undefined;
  opening: Node;
}

function literalOf(node: Node | undefined): string | null {
  if (node?.type === "Literal") {
    return stringOf(node);
  }
  if (node?.type === "TemplateLiteral" && node.expressions?.length === 0) {
    return (node.quasis ?? []).map((quasi) => cookedOf(quasi) ?? "").join("");
  }
  return null;
}

function stringsIn(node: Node | undefined): string[] {
  if (node?.type === "ConditionalExpression") {
    return [...stringsIn(node.consequent), ...stringsIn(node.alternate)];
  }
  if (node?.type === "LogicalExpression") {
    return [...stringsIn(node.left), ...stringsIn(node.right)];
  }
  if (/^TS(?:As|NonNull|Satisfies)Expression$/.test(node?.type ?? "")) {
    return stringsIn(node?.expression);
  }
  const literal = literalOf(node);
  return literal === null ? [] : [literal];
}

function containerOf(opening: Node) {
  let holder = opening.parent?.parent;
  while (holder && PASSING.has(holder.type)) {
    holder = holder.parent;
  }
  return holder?.type === "JSXElement" || holder?.type === "JSXFragment"
    ? holder
    : null;
}

function pathTo(opening: Node, container: Node) {
  const path: Node[] = [];
  let holder = opening.parent?.parent;
  while (holder && holder !== container) {
    path.push(holder);
    holder = holder.parent;
  }
  return holder ? path : null;
}

function written(opening: Node) {
  return `<${elementName(elementOf(opening))}>`;
}

function listed(names: string[]) {
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`
    : (names[0] ?? "");
}

export const noDanglingLabel = ratcheted(
  {
    fields: list([
      "Input",
      "Textarea",
      "Select",
      "SelectTrigger",
      "NativeSelect",
      "Checkbox",
      "Switch",
      "InputGroupInput",
      "NumberField",
    ]),
    labels: list(["Label", "FieldLabel", "FormLabel"]),
  },
  ({ options: { fields, labels }, report }): Visitor => {
    const ids = new Set<string>();
    const references: string[] = [];
    const declared = new Map<string, Set<string>>();
    const reassigned = new Set<string>();
    const candidates: Label[] = [];
    const labelOpenings = new Set<Node>();
    const targets: string[] = [];
    const found: Field[] = [];
    const fieldLike: Node[] = [];
    const unread: Node[] = [];

    const declare = (
      name: string | null,
      value: string | null,
      constant: boolean,
    ) => {
      if (name && value !== null) {
        declared.set(name, (declared.get(name) ?? new Set()).add(value));
      }
      if (name && !constant) {
        reassigned.add(name);
      }
    };

    const constantOf = (node: Node | undefined) => {
      const name = node?.type === "Identifier" ? (nameOf(node) ?? "") : "";
      const values = [...(declared.get(name) ?? [])];
      return values.length === 1 && !reassigned.has(name) ? values[0] : null;
    };

    const idOf = ({ id, opening }: Field) => {
      if (hasSpread(opening)) {
        return undefined;
      }
      if (!id) {
        return null;
      }
      const held = expressionOf(id);
      return literalOf(held) ?? constantOf(held) ?? undefined;
    };

    const mayRenderTarget = (container: Node) => {
      const fieldOpenings = new Set(found.map(({ opening }) => opening));
      return fieldLike.some((candidate) => {
        const path = pathTo(candidate, container);
        return (
          path !== null &&
          !path.some(
            ({ openingElement }) =>
              openingElement !== undefined &&
              (labelOpenings.has(openingElement) ||
                fieldOpenings.has(openingElement)),
          ) &&
          !found.some(
            (field) =>
              candidate.parent !== undefined &&
              pathTo(field.opening, candidate.parent) !== null,
          )
        );
      });
    };

    const check = (label: Label) => {
      const { attribute, opening, target } = label;
      const container = containerOf(opening);
      if (!container || target.trim() === "" || ids.has(target)) {
        return;
      }
      const around = found.flatMap((field) => {
        const path = pathTo(field.opening, container);
        return path ? [{ ...field, id: idOf(field), path }] : [];
      });
      if (
        around.length === 0 ||
        around.some(({ id }) => id === undefined) ||
        mayRenderTarget(container)
      ) {
        return;
      }
      const open = around.filter(
        (field) =>
          !(field.id && targets.includes(field.id)) &&
          !isNamed(field.opening) &&
          !field.path.some(
            (holder) =>
              holder.openingElement !== undefined &&
              holder.openingElement !== opening &&
              labelOpenings.has(holder.openingElement),
          ),
      );
      const [only] = open;
      if (!only) {
        return;
      }
      const name = attributeName(attribute) ?? "htmlFor";
      const shown = `<${elementName(elementOf(opening))} ${name}="${target}">`;
      const lost =
        "so the label doesn't name it and clicking the label does nothing";
      const field = written(only.opening);
      if (open.length > 1) {
        const names = [...new Set(open.map((each) => written(each.opening)))];
        report({
          message: `${shown} points at nothing, since no ${listed(names)} beside it has id="${target}", so the label names none of them and clicking it does nothing. Add id="${target}" to the field it is for.`,
          node: attribute,
        });
        return;
      }
      if (only.id) {
        report({
          message: `${shown} points at nothing, since the ${field} beside it has id="${only.id}", ${lost}. Give the ${field} id="${target}", or point ${name} at "${only.id}".`,
          node: attribute,
        });
        return;
      }
      const end = elementOf(only.opening)?.range?.[1];
      const exact =
        end !== undefined &&
        FIELDS.has(tagOf(only.opening) ?? "") &&
        !attributeOf(only.opening, "id") &&
        !only.path.some((holder) => FUNCTIONS.has(holder.type)) &&
        targets.filter((each) => each === target).length === 1 &&
        /^[^\s"&{}]+$/.test(target) &&
        !unread.some((component) => {
          const path = pathTo(component, container);
          return (
            path !== null &&
            path.every(({ openingElement }) => openingElement !== opening)
          );
        });
      report({
        fix: exact
          ? (fixer) => fixer.replaceTextRange([end, end], ` id="${target}"`)
          : undefined,
        message: `${shown} points at nothing, since the ${field} beside it has no id, ${lost}. Add id="${target}" to the ${field}.`,
        node: attribute,
      });
    };

    return {
      AssignmentPattern(node: Node) {
        declare(nameOf(node.left), literalOf(node.right), false);
      },
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node);
        const name = elementName(elementOf(node));
        for (const attribute of node.attributes ?? []) {
          const key = attributeName(attribute) ?? "";
          const held = expressionOf(attribute);
          if (key === "id" || (!tag && ID_LIKE.test(key))) {
            for (const id of stringsIn(held)) {
              ids.add(id);
            }
            if (held?.type === "Identifier") {
              references.push(nameOf(held) ?? "");
            }
          }
        }
        if (tag === "label" || labels.includes(name)) {
          const attribute =
            attributeOf(node, "htmlFor") ?? attributeOf(node, "for");
          const target = literalOf(expressionOf(attribute));
          labelOpenings.add(node);
          if (target !== null) {
            targets.push(target);
          }
          if (attribute && target !== null && !hasSpread(node)) {
            candidates.push({ attribute, opening: node, target });
          }
        }
        if (
          (tag === "input" &&
            !UNLABELED_INPUTS.has(textOf(attributeOf(node, "type")) ?? "")) ||
          tag === "select" ||
          tag === "textarea" ||
          fields.includes(name)
        ) {
          found.push({ id: attributeOf(node, "id"), opening: node });
        } else if (hostTag(node) === null && !labels.includes(name)) {
          unread.push(node);
          if (FIELD_LIKE.test(name)) {
            fieldLike.push(node);
          }
        }
      },
      "Program:exit"() {
        for (const reference of references) {
          for (const value of declared.get(reference) ?? []) {
            ids.add(value);
          }
        }
        for (const label of candidates) {
          check(label);
        }
      },
      Property(node: Node) {
        if (keyOf(node) === "id") {
          for (const id of stringsIn(valueNode(node))) {
            ids.add(id);
          }
        }
      },
      VariableDeclarator(node: Node) {
        declare(
          nameOf(node.id),
          literalOf(node.init),
          node.parent?.kind === "const",
        );
      },
    };
  },
);
