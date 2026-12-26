import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  FUNCTIONS,
  nameOf,
  type Node,
  nodesIn,
  stringOf,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { bindingOf, constantOf } from "../lib/bindings.ts";
import { containerOf } from "../lib/container.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  FIELDS,
  hasSpread,
  hostTag,
  isNamed,
  keyOf,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { sentence } from "../lib/messages.ts";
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

interface Label {
  attribute: Node;
  opening: Node;
  target: string;
}

function literalOf(value: Node | undefined): string | null {
  const node = unwrapped(value);
  if (node?.type === "Literal") {
    return stringOf(node);
  }
  if (node?.type === "TemplateLiteral" && node.expressions?.length === 0) {
    return (node.quasis ?? []).map((quasi) => cookedOf(quasi) ?? "").join("");
  }
  return null;
}

function stringsIn(value: Node | undefined, seen = new Set<Node>()): string[] {
  const node = unwrapped(value);
  if (node?.type === "Identifier" && !seen.has(node)) {
    seen.add(node);
    const binding = bindingOf(node);
    if (binding?.kind === "param" && binding.index !== undefined) {
      const param = binding.scope.params?.[binding.index];
      const match =
        param &&
        nodesIn(param).find(
          (entry) =>
            entry.type === "AssignmentPattern" &&
            nameOf(entry.left) === nameOf(node),
        );
      return stringsIn(match?.right, seen);
    }
    return stringsIn(binding?.init, seen);
  }
  if (node?.type === "ConditionalExpression") {
    return [
      ...stringsIn(node.consequent, seen),
      ...stringsIn(node.alternate, seen),
    ];
  }
  if (node?.type === "LogicalExpression") {
    return [...stringsIn(node.left, seen), ...stringsIn(node.right, seen)];
  }
  const literal = literalOf(node);
  return literal === null ? [] : [literal];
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

function inCallback(opening: Node) {
  for (let node = opening.parent; node; node = node.parent) {
    if (FUNCTIONS.has(node.type) && node.parent?.type === "CallExpression") {
      return true;
    }
  }
  return false;
}

function idOf(opening: Node) {
  const id = attributeOf(opening, "id");
  if (hasSpread(opening)) {
    return undefined;
  }
  if (!id) {
    return null;
  }
  const held = unwrapped(expressionOf(id));
  return (
    literalOf(held?.type === "Identifier" ? constantOf(held) : held) ??
    undefined
  );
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
    const candidates: Label[] = [];
    const labelOpenings = new Set<Node>();
    const targets: string[] = [];
    const found = new Set<Node>();
    const fieldLike: Node[] = [];
    const unread: Node[] = [];

    const mayRenderTarget = (container: Node) => {
      return fieldLike.some((candidate) => {
        const path = pathTo(candidate, container);
        return (
          path !== null &&
          !path.some(
            ({ openingElement }) =>
              openingElement !== undefined &&
              (labelOpenings.has(openingElement) || found.has(openingElement)),
          ) &&
          ![...found].some(
            (field) =>
              candidate.parent !== undefined &&
              pathTo(field, candidate.parent) !== null,
          )
        );
      });
    };

    const pending = new Map<Node, ((unique: boolean) => void)[]>();
    const check = (label: Label) => {
      const { attribute, opening, target } = label;
      const container = containerOf(opening);
      if (!container || target.trim() === "" || ids.has(target)) {
        return;
      }
      const around = [...found].flatMap((field) => {
        const path = pathTo(field, container);
        return path ? [{ opening: field, id: idOf(field), path }] : [];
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
      const field = describe(only.opening);
      if (open.length > 1) {
        const names = [...new Set(open.map((each) => describe(each.opening)))];
        report({
          message: `${shown} points at nothing, since no ${sentence(names, "or")} beside it has id="${target}", so the label names none of them and clicking it does nothing. Add id="${target}" to the field it is for.`,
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
      const claims = pending.get(only.opening) ?? [];
      pending.set(only.opening, claims);
      const end = elementOf(only.opening)?.range?.[1];
      const repeated =
        inCallback(only.opening) ||
        only.path.some((holder) => FUNCTIONS.has(holder.type));
      const exact =
        end !== undefined &&
        FIELDS.has(tagOf(only.opening) ?? "") &&
        !attributeOf(only.opening, "id") &&
        !repeated &&
        targets.filter((each) => each === target).length === 1 &&
        /^[^\s"&{}]+$/.test(target) &&
        !unread.some((component) => {
          const path = pathTo(component, container);
          return (
            path !== null &&
            path.every(({ openingElement }) => openingElement !== opening)
          );
        });
      const advice = repeated
        ? `Give each ${field} a unique id and use it for ${name} on its label.`
        : `Add id="${target}" to the ${field}.`;
      claims.push((unique) =>
        report({
          fix:
            exact && unique
              ? (fixer) => fixer.replaceTextRange([end, end], ` id="${target}"`)
              : undefined,
          message: `${shown} points at nothing, since the ${field} beside it has no id, ${lost}. ${advice}`,
          node: attribute,
        }),
      );
    };

    return {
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
          found.add(node);
        } else if (hostTag(node) === null && !labels.includes(name)) {
          unread.push(node);
          if (FIELD_LIKE.test(name)) {
            fieldLike.push(node);
          }
        }
      },
      "Program:exit"() {
        for (const label of candidates) {
          check(label);
        }
        for (const claims of pending.values()) {
          for (const emit of claims) {
            emit(claims.length === 1);
          }
        }
      },
      Property(node: Node) {
        if (keyOf(node) === "id") {
          for (const id of stringsIn(valueNode(node))) {
            ids.add(id);
          }
        }
      },
    };
  },
);
