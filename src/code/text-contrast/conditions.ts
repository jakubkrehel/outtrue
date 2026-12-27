import { nameOf, type Node, unwrapped } from "../../lib/ast.ts";
import { type Color } from "../../lib/palette.ts";
import {
  type ContrastState,
  isPainting,
  type Model,
  placedRoles,
} from "./theme.ts";

export interface Written {
  node: Node;
  text: string;
}

export interface Need {
  allowed: readonly string[];
  variable: string;
}

export interface Alternative {
  choices: readonly (readonly [string, boolean])[];
  exempt: boolean;
  needs: readonly Need[];
  outside: readonly Need[];
  tokens: Written[];
  unless: readonly (readonly Need[])[];
  values: ReadonlyMap<string, string>;
}

export interface Group {
  alternatives: Alternative[];
}

export type Part = Group | Written;

export function isGroup(part: Part): part is Group {
  return "alternatives" in part;
}

interface Test {
  conjuncts: string[];
  equality?: { negated: boolean; value: string; variable: string };
  negation?: string;
}

export interface Facts {
  tests: Map<string, boolean>;
  values: Map<string, string>;
}

export function literalOf(node: Node | null | undefined) {
  const inner = unwrapped(node);
  if (inner?.type === "Literal" && typeof inner.value !== "object") {
    return String(inner.value);
  }
  if (inner?.type === "Literal" && inner.value === null) {
    return "null";
  }
  return inner?.type === "Identifier" && nameOf(inner) === "undefined"
    ? "undefined"
    : null;
}

function parsedTest(reading: Reading, node: Node, key: string): Test {
  if (node.type === "LogicalExpression" && node.operator === "&&") {
    return {
      conjuncts: [node.left, node.right].flatMap((side) => {
        const each = unwrapped(side);
        if (!each) {
          return [];
        }
        const sideKey = testKey(reading, each);
        return reading.tests.get(sideKey)?.conjuncts ?? [sideKey];
      }),
    };
  }
  if (node.type === "UnaryExpression" && node.operator === "!") {
    const argument = unwrapped(node.argument);
    return argument
      ? { conjuncts: [key], negation: testKey(reading, argument) }
      : { conjuncts: [key] };
  }
  if (
    node.type === "BinaryExpression" &&
    /^[!=]==$/.test(node.operator ?? "")
  ) {
    const [variable, value] =
      literalOf(node.right) === null
        ? [unwrapped(node.right), literalOf(node.left)]
        : [unwrapped(node.left), literalOf(node.right)];
    if (variable && value !== null && literalOf(variable) === null) {
      return {
        conjuncts: [key],
        equality: {
          negated: node.operator?.startsWith("!") ?? false,
          value,
          variable: testKey(reading, variable),
        },
      };
    }
  }
  return { conjuncts: [key] };
}

export function testKey(reading: Reading, node: Node) {
  const inner = unwrapped(node) ?? node;
  const key = reading.source.getText(inner).replaceAll(/\s+/g, " ").trim();
  if (!reading.tests.has(key)) {
    reading.tests.set(key, parsedTest(reading, inner, key));
  }
  return key;
}

const FALSY = new Set(["", "0", "NaN", "false", "null", "undefined"]);

export function truthOf(
  reading: Reading,
  facts: Facts,
  test: string,
  depth = 0,
): boolean | undefined {
  const known = facts.tests.get(test);
  if (known !== undefined) {
    return known;
  }
  const held = facts.values.get(test);
  if (held !== undefined) {
    return !FALSY.has(held);
  }
  const parsed = reading.tests.get(test);
  if (!parsed || depth > 8) {
    return undefined;
  }
  if (parsed.conjuncts.length > 1) {
    const truths = parsed.conjuncts.map((conjunct) =>
      truthOf(reading, facts, conjunct, depth + 1),
    );
    return truths.includes(false)
      ? false
      : truths.every((truth) => truth === true)
        ? true
        : undefined;
  }
  if (parsed.negation !== undefined) {
    const inner = truthOf(reading, facts, parsed.negation, depth + 1);
    return inner === undefined ? undefined : !inner;
  }
  const value = parsed.equality && facts.values.get(parsed.equality.variable);
  return parsed.equality && value !== undefined
    ? (value === parsed.equality.value) !== parsed.equality.negated
    : undefined;
}

function learnTest(
  reading: Reading,
  facts: Facts,
  test: string,
  truth: boolean,
  depth = 0,
) {
  facts.tests.set(test, truth);
  const parsed = reading.tests.get(test);
  if (!parsed || depth > 8) {
    return;
  }
  if (parsed.conjuncts.length > 1) {
    for (const conjunct of truth ? parsed.conjuncts : []) {
      learnTest(reading, facts, conjunct, true, depth + 1);
    }
    return;
  }
  if (parsed.negation !== undefined) {
    learnTest(reading, facts, parsed.negation, !truth, depth + 1);
  }
  if (parsed.equality && truth !== parsed.equality.negated) {
    facts.values.set(parsed.equality.variable, parsed.equality.value);
  }
}

function applyChoice(reading: Reading, seed: Facts, alternative: Alternative) {
  const facts = { tests: new Map(seed.tests), values: new Map(seed.values) };
  for (const [test, selected] of alternative.choices) {
    const known = truthOf(reading, facts, test);
    if (known !== undefined && known !== selected) {
      return null;
    }
    learnTest(reading, facts, test, selected);
  }
  if (!consistent(facts, alternative)) {
    return null;
  }
  for (const [variable, value] of alternative.values) {
    facts.values.set(variable, value);
  }
  for (const { allowed, variable } of alternative.needs) {
    const [only] = allowed;
    if (only !== undefined && allowed.length === 1) {
      facts.values.set(variable, only);
    }
  }
  return facts;
}

function holds(facts: Facts, { allowed, variable }: Need) {
  const value = facts.values.get(variable);
  return value === undefined ? undefined : allowed.includes(value);
}

function consistent(facts: Facts, alternative: Alternative) {
  return (
    [...alternative.values].every(([variable, value]) => {
      const known = facts.values.get(variable);
      const truth = facts.tests.get(variable);
      return (
        (known === undefined || known === value) &&
        (truth === undefined || truth !== FALSY.has(value))
      );
    }) &&
    alternative.needs.every((need) => holds(facts, need) !== false) &&
    alternative.outside.every((need) => holds(facts, need) === false) &&
    !alternative.unless.some((needs) =>
      needs.every((need) => holds(facts, need) === true),
    )
  );
}

export interface Reading {
  functions: Set<string>;
  level: string;
  model: Model;
  openings: [opening: Node, attribute: Node][];
  resolved: Map<string, Color[] | null>;
  source: { getText: (node?: Node) => string };
  strict: boolean;
  styled: Set<string>;
  tests: Map<string, Test>;
  written: string[];
}

// A choice that changes only hover must not constrain the resting pair.
// Collect each alternative once, then solve only the choices that can paint
// the state being measured.
function paintChoices(model: Model, parts: Part[]) {
  const rest = new Set<Alternative>();
  const choices = new Map<ContrastState, Set<Alternative>>([["rest", rest]]);
  function add({ text }: Written, choice?: Alternative) {
    const { base, dark, interaction, overlay } = placedRoles(model, text);
    if (interaction) {
      const group = choices.get(interaction.state) ?? new Set<Alternative>();
      if (choice) group.add(choice);
      choices.set(interaction.state, group);
    } else if (
      choice &&
      (overlay || base.some(isPainting) || dark.some(isPainting))
    ) {
      rest.add(choice);
    }
  }
  for (const part of parts) {
    if (!isGroup(part)) add(part);
    else
      for (const choice of part.alternatives) {
        for (const token of choice.tokens) add(token, choice);
      }
  }
  for (const [state, group] of choices) {
    if (state !== "rest") for (const choice of rest) group.add(choice);
    if (state === "focus-visible")
      for (const choice of choices.get("focus") ?? []) group.add(choice);
  }
  return choices;
}

interface State {
  state: ContrastState;
  exempt: boolean;
  facts: Facts;
  tokens: Written[];
}

interface Focus {
  group: Group;
  choice: Alternative;
}

function resolveGroups(
  reading: Reading,
  groups: Group[],
  relevant: ReadonlySet<Alternative>,
  start: Facts,
  focus?: Focus,
) {
  for (const forcing of [false, true]) {
    const picks = new Map<Group, Alternative>();
    let budget = 200;
    const solve = (index: number, facts: Facts): Facts | null => {
      const group = groups[index];
      if (!group) {
        return facts;
      }
      if (group === focus?.group) {
        return solve(index + 1, facts);
      }
      budget -= 1;
      if (budget < 0) {
        return null;
      }
      const open = group.alternatives.flatMap((alternative) => {
        const next = applyChoice(reading, facts, alternative);
        return next ? [{ alternative, next }] : [];
      });
      for (const { alternative, next } of open) {
        if (relevant.has(alternative) && (!forcing || open.length !== 1))
          continue;
        picks.set(group, alternative);
        const solved = solve(index + 1, next);
        if (solved) {
          return solved;
        }
      }
      picks.delete(group);
      return null;
    };
    const facts = solve(0, start);
    if (facts) {
      if (focus) picks.set(focus.group, focus.choice);
      return { facts, picks };
    }
  }
  return null;
}

export function* statesOf(reading: Reading, parts: Part[], seed: Facts) {
  const groups = parts.filter(isGroup);
  for (const [state, relevant] of paintChoices(reading.model, parts)) {
    yield* choicesFor(reading, parts, seed, groups, state, relevant);
  }
}

function choicesFor(
  reading: Reading,
  parts: Part[],
  seed: Facts,
  groups: Group[],
  state: ContrastState,
  relevant: ReadonlySet<Alternative>,
): State[] {
  // Isolate each paint change. Other groups may supply a color only
  // when the facts force a single choice. Never guess two independent colors.
  const build = (focus?: Focus): State[] => {
    const chosen = focus?.choice;
    const start = chosen ? applyChoice(reading, seed, chosen) : seed;
    if (!start) {
      return [];
    }
    const resolved = resolveGroups(reading, groups, relevant, start, focus);
    if (!resolved) {
      return [];
    }
    const { facts, picks } = resolved;
    return [
      {
        state,
        exempt: [...picks.values()].some(
          (alternative) => alternative.exempt && relevant.has(alternative),
        ),
        facts,
        tokens: parts.flatMap((part) =>
          isGroup(part) ? (picks.get(part)?.tokens ?? []) : [part],
        ),
      },
    ];
  };
  return [
    ...build(),
    ...groups.flatMap((group) =>
      group.alternatives
        .filter((alternative) => relevant.has(alternative))
        .flatMap((alternative) => build({ group, choice: alternative })),
    ),
  ];
}
