import {
  cookedOf,
  nameOf,
  type Node,
  stringOf,
  unwrapped,
  valueNode,
} from "../../lib/ast.ts";
import { bindingOf, constantOf } from "../../lib/bindings.ts";
import { tokensOf } from "../../lib/classes.ts";
import { keyOf } from "../../lib/elements.ts";
import {
  type Alternative,
  emptyFacts,
  type Facts,
  type Group,
  isGroup,
  literalOf,
  type Need,
  type Part,
  type Reading,
  testKey,
} from "./conditions.ts";

const MERGING = new Set(["cn", "twMerge"]);

const DISABLED = /disabled|inactive/i;

function propertyOf(object: Node | null | undefined, key: string) {
  return valueNode(
    (object?.properties ?? []).find((property) => keyOf(property) === key),
  );
}

export function leavesClass(argument: Node | undefined, depth = 0): boolean {
  if (argument?.type !== "Identifier" || depth > 4) {
    return false;
  }
  const binding = bindingOf(argument);
  if (binding?.role !== "rest") {
    return false;
  }
  const holder =
    binding.kind === "param"
      ? binding.scope.params?.[binding.index ?? -1]
      : binding.declarator?.id;
  const pattern = holder?.type === "AssignmentPattern" ? holder.left : holder;
  return (
    (pattern?.properties ?? []).some((property) =>
      ["class", "className"].includes(keyOf(property) ?? ""),
    ) || leavesClass(unwrapped(binding.declarator?.init), depth + 1)
  );
}

interface Walk {
  facts: Facts;
  merged: boolean;
  reading: Reading;
  seen: Set<Node>;
  unreadable: boolean;
}

export function walkOf(reading: Reading): Walk {
  return {
    facts: emptyFacts(),
    merged: false,
    reading,
    seen: new Set(),
    unreadable: false,
  };
}

function joined(first: Alternative, second: Alternative): Alternative {
  return {
    choices: [...first.choices, ...second.choices],
    exempt: first.exempt || second.exempt,
    needs: [...first.needs, ...second.needs],
    outside: [...first.outside, ...second.outside],
    tokens: [...first.tokens, ...second.tokens],
    unless: [...first.unless, ...second.unless],
    values: new Map([...first.values, ...second.values]),
  };
}

const NOTHING: Alternative = {
  choices: [],
  exempt: false,
  needs: [],
  outside: [],
  tokens: [],
  unless: [],
  values: new Map(),
};

function combine(parts: Part[]): Alternative[] {
  let combos = [NOTHING];
  for (const part of parts) {
    combos = isGroup(part)
      ? combos
          .flatMap((combo) =>
            part.alternatives.map((alternative) => joined(combo, alternative)),
          )
          .slice(0, 32)
      : combos.map((combo) => joined(combo, { ...NOTHING, tokens: [part] }));
  }
  return combos;
}

function groupOf(
  options: Part[][],
  extra: (index: number) => Partial<Alternative>,
): Group {
  return {
    alternatives: options.flatMap((parts, index) =>
      combine(parts).map((alternative) =>
        joined(alternative, { ...NOTHING, ...extra(index) }),
      ),
    ),
  };
}

function testedGroup(
  walk: Walk,
  condition: Node | undefined,
  options: Part[][],
): Group {
  const literal = unwrapped(condition);
  if (literal?.type === "Literal") {
    return { alternatives: combine(options[literal.value ? 0 : 1] ?? []) };
  }
  const test = condition && testKey(walk.reading, condition);
  return groupOf(options, (index) =>
    test === undefined
      ? {}
      : {
          choices: [[test, index === 0]],
          exempt: DISABLED.test(test),
        },
  );
}

function keyedGroup(
  options: Part[][],
  {
    keys,
    labels,
    variable,
  }: { keys: string[]; labels: string[]; variable: string },
): Group {
  const { alternatives } = groupOf(options, (index) => ({
    exempt: DISABLED.test(variable) || DISABLED.test(labels[index] ?? ""),
    values: new Map([[variable, keys[index] ?? ""]]),
  }));
  return {
    alternatives: [
      ...alternatives,
      { ...NOTHING, outside: [{ allowed: keys, variable }] },
    ],
  };
}

function objectOf(walk: Walk, held: Node | null | undefined): Node | null {
  const inner = unwrapped(held);
  if (inner?.type === "ObjectExpression") {
    return inner;
  }
  if (inner?.type === "Identifier" && !walk.seen.has(inner)) {
    walk.seen.add(inner);
    return objectOf(walk, unwrapped(constantOf(inner)));
  }
  if (inner?.type === "MemberExpression" && !inner.computed) {
    return objectOf(
      walk,
      propertyOf(objectOf(walk, inner.object), nameOf(inner.property) ?? ""),
    );
  }
  return null;
}

function entriesOf(object: Node | null) {
  return (object?.properties ?? []).filter(
    (entry) => entry.type === "Property",
  );
}

const CLASS_KEYS = new Set(["class", "className"]);

function variantParts(walk: Walk, definition: Node, call: Node): Part[] {
  const [base, config] = definition.arguments ?? [];
  const passed = objectOf(walk, call.arguments?.[0]);
  const settings = objectOf(walk, config);
  const defaultNode = propertyOf(settings, "defaultVariants");
  const defaults = objectOf(walk, defaultNode);
  const parts = partsOf(walk, base);
  const knownProps =
    !call.arguments?.length ||
    (passed && passed.properties?.every((entry) => keyOf(entry) !== null));
  if (!knownProps || (defaultNode && !defaults)) {
    walk.unreadable = true;
    return [];
  }
  // CVA drops undefined props before applying defaults. Explicit null disables a variant.
  const selected = new Map<string, Node>();
  for (const property of [...entriesOf(defaults), ...entriesOf(passed)]) {
    const key = keyOf(property);
    const value = unwrapped(valueNode(property));
    if (
      key !== null &&
      value &&
      !(value.type === "Identifier" && nameOf(value) === "undefined")
    ) {
      selected.set(key, value);
    }
  }
  const named = `cva:${call.range?.join(":") ?? ""}:`;
  const variableOf = (key: string) => {
    const given = selected.get(key);
    return given && literalOf(given) === null
      ? testKey(walk.reading, given)
      : `${named}${key}`;
  };
  for (const [key, given] of selected) {
    if (given.type === "Literal" && !CLASS_KEYS.has(key))
      walk.facts.values.set(named + key, String(given.value));
  }
  for (const property of entriesOf(
    objectOf(walk, propertyOf(settings, "variants")),
  )) {
    const key = keyOf(property) ?? "";
    const entries = entriesOf(objectOf(walk, valueNode(property)));
    const given = selected.get(key);
    if (!given) {
      walk.facts.values.set(named + key, "undefined");
      continue;
    }
    if (given.type === "Literal") {
      if (given.value === null) {
        continue;
      }
      const picked = entries.find(
        (entry) => keyOf(entry) === String(given.value),
      );
      parts.push(...partsOf(walk, picked && valueNode(picked)));
      continue;
    }
    parts.push(
      keyedGroup(
        entries.map((entry) => partsOf(walk, valueNode(entry))),
        {
          keys: entries.map((entry) => keyOf(entry) ?? ""),
          labels: entries.map((entry) => `${key} ${keyOf(entry) ?? ""}`),
          variable: variableOf(key),
        },
      ),
    );
  }
  for (const compound of propertyOf(settings, "compoundVariants")?.elements ??
    []) {
    const object = objectOf(walk, compound);
    const classes =
      propertyOf(object, "className") ?? propertyOf(object, "class");
    walk.unreadable ||=
      entriesOf(object).length !== (object?.properties ?? []).length;
    const needs = entriesOf(object).flatMap((entry): Need[] => {
      const key = keyOf(entry);
      if (key !== null && CLASS_KEYS.has(key)) {
        return [];
      }
      const held = unwrapped(valueNode(entry));
      const allowed = (
        held?.type === "ArrayExpression" ? (held.elements ?? []) : [held]
      ).map((each) => literalOf(each));
      if (key === null || !allowed.every((value) => value !== null)) {
        walk.unreadable = true;
        return [];
      }
      return [{ allowed, variable: variableOf(key) }];
    });
    const exempt = DISABLED.test(
      compound ? walk.reading.source.getText(compound) : "",
    );
    parts.push(
      groupOf([partsOf(walk, classes), []], (index) =>
        index === 0 ? { exempt, needs } : { unless: [needs] },
      ),
    );
  }
  parts.push(
    ...partsOf(
      walk,
      propertyOf(passed, "className") ?? propertyOf(passed, "class"),
    ),
  );
  return parts;
}

function templateParts(walk: Walk, template: Node): Part[] {
  const quasis = (template.quasis ?? []).map((quasi) => cookedOf(quasi) ?? "");
  return (template.quasis ?? []).flatMap((quasi, index) => {
    const raw = quasis[index] ?? "";
    const next = quasis[index + 1];
    const words = tokensOf(raw);
    if (index > 0 && !/^\s/.test(raw)) {
      words.shift();
    }
    if (next !== undefined && !/\s$/.test(raw)) {
      words.pop();
    }
    const expression = template.expressions?.[index];
    const apart =
      (raw === "" ? index === 0 : /\s$/.test(raw)) &&
      (next === "" ? index + 2 === quasis.length : /^\s/.test(next ?? ""));
    const parts: Part[] = words.map((text) => ({ node: quasi, text }));
    if (expression && apart) {
      parts.push(...partsOf(walk, expression));
    }
    return parts;
  });
}

function memberParts(walk: Walk, member: Node): Part[] {
  const object = objectOf(walk, member.object);
  const key = member.computed
    ? member.property?.type === "Literal"
      ? String(member.property.value)
      : null
    : nameOf(member.property);
  if (key !== null) {
    return partsOf(walk, propertyOf(object, key));
  }
  const entries = entriesOf(object);
  const keys = entries.map((entry) => keyOf(entry) ?? "");
  return entries.length > 0 && member.property
    ? [
        keyedGroup(
          entries.map((entry) => partsOf(walk, valueNode(entry))),
          {
            keys,
            labels: keys,
            variable: testKey(walk.reading, member.property),
          },
        ),
      ]
    : [];
}

function objectParts(walk: Walk, object: Node): Part[] {
  return (object.properties ?? []).flatMap((property): Part[] => {
    const key = keyOf(property);
    const applied = unwrapped(valueNode(property));
    if (key === null || applied?.value === false) {
      return [];
    }
    const tokens = tokensOf(key).map((text) => ({
      node: property.key ?? property,
      text,
    }));
    return applied?.value === true
      ? tokens
      : [testedGroup(walk, applied ?? undefined, [tokens, []])];
  });
}

function callParts(walk: Walk, call: Node): Part[] {
  const name = nameOf(call.callee) ?? "";
  if (walk.reading.functions.has(name)) {
    walk.merged ||= MERGING.has(name);
    return (call.arguments ?? []).flatMap((argument) =>
      partsOf(walk, argument),
    );
  }
  const definition =
    call.callee?.type === "Identifier"
      ? unwrapped(constantOf(call.callee))
      : null;
  if (
    definition?.type !== "CallExpression" ||
    nameOf(definition.callee) !== "cva"
  )
    return [];
  if (walk.seen.has(definition)) {
    walk.unreadable = true;
    return [];
  }
  walk.seen.add(definition);
  const parts = variantParts(walk, definition, call);
  walk.seen.delete(definition);
  return parts;
}

export function partsOf(walk: Walk, node: Node | null | undefined): Part[] {
  const inner = unwrapped(node);
  switch (inner?.type) {
    case "Literal": {
      return tokensOf(stringOf(inner) ?? "").map((text) => ({
        node: inner,
        text,
      }));
    }
    case "TemplateLiteral": {
      return templateParts(walk, inner);
    }
    case "JSXExpressionContainer": {
      return partsOf(walk, inner.expression);
    }
    case "CallExpression": {
      return callParts(walk, inner);
    }
    case "ConditionalExpression": {
      return [
        testedGroup(walk, inner.test, [
          partsOf(walk, inner.consequent),
          partsOf(walk, inner.alternate),
        ]),
      ];
    }
    case "LogicalExpression": {
      const right = partsOf(walk, inner.right);
      return [
        testedGroup(
          walk,
          inner.operator === "??" ? undefined : inner.left,
          inner.operator === "&&"
            ? [right, []]
            : [partsOf(walk, inner.left), right],
        ),
      ];
    }
    case "ArrayExpression": {
      return (inner.elements ?? []).flatMap((element) =>
        partsOf(walk, element),
      );
    }
    case "ObjectExpression": {
      return objectParts(walk, inner);
    }
    case "Identifier": {
      if (walk.seen.has(inner)) {
        return [];
      }
      walk.seen.add(inner);
      return partsOf(walk, unwrapped(constantOf(inner)));
    }
    case "MemberExpression": {
      return memberParts(walk, inner);
    }
    default: {
      return [];
    }
  }
}
