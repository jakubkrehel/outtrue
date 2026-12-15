import {
  cookedOf,
  keyOf,
  markupKind,
  type Node,
  stringOf,
  unwrapped,
  valueNode,
} from "./ast.ts";
import {
  classConstant,
  constantsOf,
  helperOf,
  readsJSXArguments,
} from "./class-bindings.ts";
import { classInputs, hasClassList } from "./class-inputs.ts";
import { quotedVerbatim } from "./template.ts";

export interface ClassString {
  locked?: boolean;
  conditional?: boolean;
  node: Node;
  text: string;
}

type Reading = "attributes" | "classes" | "config" | "props" | "variants";

const CLASS_KEYS = new Set(["class", "className"]);

const VARIANT_KEYS = new Map<string, Reading>([
  ["base", "classes"],
  ["slots", "variants"],
  ["compoundSlots", "attributes"],
  ["compoundVariants", "attributes"],
  ["variants", "variants"],
]);

function isApart(quasis: string[], index: number) {
  const before = quasis[index] ?? "";
  const after = quasis[index + 1] ?? "";
  return (
    (before === "" ? index === 0 : /\s$/.test(before)) &&
    (after === "" ? index === quasis.length - 2 : /^\s/.test(after))
  );
}

export interface ClassAnalysis {
  strings: ClassString[];
  unknown: Node[];
}

function conditional(strings: ClassString[]) {
  return strings.map((string) => ({ ...string, conditional: true }));
}

function lock(strings: ClassString[]) {
  return strings.map((string) => ({ ...string, locked: true }));
}

// The same walk serves rules that can check one literal and rules that
// need the full class list. Keep the sources of uncertainty for the latter.
export function analyzeClasses(
  roots: Node[],
  functions?: string[],
  consumed = new WeakSet<Node>(),
  constants = roots[0] ? constantsOf(roots[0]) : new Map<string, Node>(),
): ClassAnalysis {
  const open = new Set<Node>();
  const unknown: Node[] = [];
  const skip = (node: Node): ClassString[] => {
    unknown.push(node);
    return [];
  };
  const read = (
    node: Node | null | undefined,
    reading: Reading = "classes",
    interpolate = false,
  ): ClassString[] => {
    if (!node) return [];
    const each = (child: Node | null | undefined) =>
      read(child, reading, interpolate);
    const kind = markupKind(node);
    if (
      reading === "attributes" &&
      (kind === "literal" || node.type === "TemplateLiteral")
    )
      return [];
    if (kind === "literal") {
      const text = stringOf(node);
      if (text === null) return [];
      return [{ node, text, locked: !quotedVerbatim(node, text) }];
    }
    if (kind === "expression") return each(node.expression);
    switch (node.type) {
      case "TSAsExpression":
      case "TSNonNullExpression":
      case "TSSatisfiesExpression":
        return each(node.expression);
      case "TemplateLiteral": {
        const quasis = (node.quasis ?? []).map(
          (quasi) => cookedOf(quasi) ?? "",
        );
        const strings = (node.quasis ?? []).flatMap((quasi, index) => {
          let text = quasis[index] ?? "";
          if (index > 0) text = text.replace(/^\S+/, "");
          if (index < quasis.length - 1) text = text.replace(/\S+$/, "");
          return text ? [{ node: quasi, text, locked: true }] : [];
        });
        return [
          ...strings,
          ...(node.expressions ?? []).flatMap((expression, index) => {
            if (isApart(quasis, index)) return read(expression, reading, true);
            consumed.add(expression);
            return skip(expression);
          }),
        ];
      }
      case "CallExpression":
        return readCall(node);
      case "ConditionalExpression":
        return conditional([...each(node.consequent), ...each(node.alternate)]);
      case "LogicalExpression": {
        if (
          node.operator === "&&" &&
          node.left?.type === "Literal" &&
          !node.left.value
        ) {
          if (node.right) consumed.add(node.right);
          return [];
        }
        return conditional([
          ...(node.operator === "&&" ? [] : each(node.left)),
          ...each(node.right),
        ]);
      }
      case "ArrayExpression":
        return interpolate ? skip(node) : (node.elements ?? []).flatMap(each);
      case "ObjectExpression": {
        if (interpolate) return skip(node);
        return (node.properties ?? []).flatMap((property) =>
          readProperty(property, reading),
        );
      }
      case "MemberExpression":
      case "Identifier": {
        if (node.type === "Identifier" && node.name === "undefined") return [];
        const value = classConstant(node, constants);
        if (!value || open.has(value)) return skip(node);
        open.add(value);
        const strings = lock(each(value));
        open.delete(value);
        return strings;
      }
      default:
        return skip(node);
    }
  };

  function readCall(node: Node): ClassString[] {
    if (open.size) return skip(node);
    const helper = helperOf(node, functions);
    const args = node.arguments ?? [];
    if (!helper) {
      unknown.push(node);
      const mode = readsJSXArguments(node) ? "props" : "attributes";
      return args.flatMap((arg) => read(arg, mode));
    }
    consumed.add(node);
    if (helper === "variants" || helper === "tv") {
      const first = unwrapped(args[0]);
      const held =
        first?.type === "Identifier"
          ? unwrapped(classConstant(first, constants))
          : first;
      if (held?.type === "ObjectExpression") return read(first, "config");
      if (helper === "variants") return skip(node);
    }
    return args.flatMap((arg, index) =>
      read(
        arg,
        helper === "cva" && (index === 1 || args.length === 1)
          ? "config"
          : "classes",
      ),
    );
  }

  function readProperty(property: Node, reading: Reading): ClassString[] {
    if (property.type !== "Property") return skip(property);
    const name = keyOf(property) ?? "";
    const value = valueNode(property);
    if (reading === "variants") return read(value, reading);
    if (reading === "config") {
      const field = VARIANT_KEYS.get(name);
      return field ? read(value, field) : [];
    }
    if (value?.type === "Literal" && !value.value) return [];
    if (reading === "props" || reading === "attributes") {
      if (CLASS_KEYS.has(name)) return read(value);
      if (
        reading === "attributes" ||
        (!property.computed && property.key?.type !== "Literal")
      )
        return [];
    }
    const keys = property.computed
      ? lock(read(property.key))
      : name && property.key
        ? [{ node: property.key, text: name, locked: true }]
        : [];
    return value?.type === "Literal" && value.value === true
      ? keys
      : conditional(keys);
  }

  const removed = new Set<string>();
  let toggled = hasClassList(roots[0]?.parent);
  const strings = roots.flatMap((root): ClassString[] => {
    const inputs = classInputs(root);
    const mixed = inputs.length > 1;
    if (mixed) unknown.push(root);
    return inputs.flatMap((input): ClassString[] => {
      const { node } = input;
      switch (input.kind) {
        case "toggle": {
          toggled = true;
          if (input.enabled === false) {
            removed.add(input.text);
            return [];
          }
          return [
            {
              node,
              text: input.text,
              conditional: input.enabled === undefined,
              locked: true,
            },
          ];
        }
        case "partial":
          consumed.add(node);
          return [];
        case "text":
          return [{ node, text: input.text, locked: true }];
        case "value": {
          const values = read(node, "classes", mixed);
          return mixed ? lock(values) : values;
        }
      }
    });
  });
  if (toggled) {
    for (const string of strings) {
      string.locked = true;
      if (removed.size)
        string.text = string.text.replace(/\S+/g, (token) =>
          removed.has(token) ? "" : token,
        );
    }
  }
  return { strings, unknown };
}

export function classStrings(
  root: Node | null | undefined,
  constants = new Map<string, Node>(),
  functions?: string[],
) {
  return root
    ? analyzeClasses([root], functions, undefined, constants).strings
    : [];
}
