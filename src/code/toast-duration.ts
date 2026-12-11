import {
  elementOf,
  type Fixer,
  lastName,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { isShadowed } from "../lib/bindings.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  keyOf,
} from "../lib/elements.ts";
import { sourceOf } from "../lib/imports.ts";
import { boolean } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const FLOOR = 5000;

const TIMED = new Set([
  "custom",
  "error",
  "info",
  "message",
  "success",
  "toast",
  "warning",
]);

const ERROR = {
  lead: "This error toast",
  lost: "the error can disappear before someone reads it",
};

type Kept = typeof ERROR;

function propertiesOf(node: Node | undefined) {
  const object = unwrapped(node);
  const properties = object?.properties ?? [];
  return object?.type === "ObjectExpression" &&
    properties.every((property) => keyOf(property) !== null)
    ? new Map(properties.map((property) => [keyOf(property) ?? "", property]))
    : null;
}

function isOn(property: Node | undefined) {
  const value = valueNode(property);
  return (
    value !== undefined &&
    !(value.type === "Literal" && !value.value) &&
    nameOf(value) !== "undefined"
  );
}

function isShown(property: Node | undefined) {
  const value = unwrapped(valueNode(property));
  return (
    value?.type === "JSXElement" ||
    value?.type === "JSXFragment" ||
    propertiesOf(value)?.has("label") === true
  );
}

function timerMatters(properties: Map<string, Node>) {
  const dismissible = valueNode(properties.get("dismissible"));
  return (
    properties.has("onAutoClose") ||
    (dismissible !== undefined &&
      !(dismissible.type === "Literal" && dismissible.value === true))
  );
}

function seconds(milliseconds: number) {
  const value = milliseconds / 1000;
  return `${value} second${value === 1 ? "" : "s"}`;
}

function carried(properties: Map<string, Node>): Kept | null {
  const action = isShown(properties.get("action"));
  if (!action && !isShown(properties.get("cancel"))) {
    return null;
  }
  const noun = action ? "action" : "button";
  const shown = valueNode(properties.get(action ? "action" : "cancel"));
  const label = valueNode(propertiesOf(shown)?.get("label"));
  const what =
    label?.type === "Literal" && typeof label.value === "string"
      ? `the "${label.value}" ${noun}`
      : action
        ? "an action"
        : "a cancel button";
  return {
    lead: `This toast carries ${what} and`,
    lost: `the ${noun} can disappear before someone reaches it`,
  };
}

function endOf(node: Node | undefined) {
  return node?.range?.[1] ?? 0;
}

function sonnerNames(program: Node, wanted: string) {
  const names = new Set<string>();
  for (const statement of program.body ?? []) {
    if (sourceOf(statement) !== "sonner") {
      continue;
    }
    for (const specifier of statement.specifiers ?? []) {
      if (
        specifier.type === "ImportSpecifier" &&
        nameOf(specifier.imported) === wanted
      ) {
        names.add(nameOf(specifier.local) ?? "");
      }
    }
  }
  return names;
}

export const toastDuration = ratcheted(
  { errors: boolean(false) },
  ({ options: { errors }, report, source }): Visitor => {
    let toasts = new Set<string>();
    let toasters = new Set<string>();

    const checkLength = (
      value: Node | undefined,
      every: boolean,
      written: (text: string) => string,
    ) => {
      const milliseconds = value?.type === "Literal" ? value.value : null;
      if (!value || typeof milliseconds !== "number" || milliseconds >= FLOOR) {
        return;
      }
      const wanted = milliseconds === 0 ? "Infinity" : String(FLOOR);
      const [start = 0, end = 0] = value.range ?? [];
      const scope = every ? "every toast" : "this toast";
      const was = written(source.getText(value));
      report({
        fix: (fixer: Fixer) => fixer.replaceTextRange([start, end], wanted),
        message:
          milliseconds === 0
            ? `${was} reads as no duration, so sonner closes ${scope} ${every ? "after its default 4 seconds" : "on its usual timer"} anyway. Write ${written(wanted)} to keep ${every ? "them" : "it"} open.`
            : `${was} closes ${scope} after ${seconds(milliseconds)}, before most people finish reading. Write ${written(wanted)}.`,
        node: value,
      });
    };

    const keepOpen = (
      call: Node,
      properties: Map<string, Node>,
      held: Node | undefined,
      closing: string,
    ) => {
      const [first, options] = call.arguments ?? [];
      const last = [...properties.values()].at(-1);
      const object = unwrapped(options);
      if (held) {
        const end = Math.max(endOf(held), endOf(last));
        const between = source.getText().slice(endOf(held), end);
        return (fixer: Fixer) =>
          fixer.replaceTextRange(
            [held.range?.[0] ?? 0, end],
            `Infinity${between}${closing}`,
          );
      }
      if (last) {
        return (fixer: Fixer) =>
          fixer.replaceTextRange(
            [endOf(last), endOf(last)],
            `, duration: Infinity${closing}`,
          );
      }
      const [start = 0, end = 0] = object?.range ?? [];
      return object
        ? (fixer: Fixer) =>
            fixer.replaceTextRange(
              [start, end],
              `{ duration: Infinity${closing} }`,
            )
        : first && call.arguments?.length === 1
          ? (fixer: Fixer) =>
              fixer.replaceTextRange(
                [endOf(first), endOf(first)],
                `, { duration: Infinity${closing} }`,
              )
          : undefined;
    };

    const reportKept = (
      call: Node,
      properties: Map<string, Node>,
      held: Node | undefined,
      { lead, lost }: Kept,
    ) => {
      const dismissed =
        isShown(properties.get("cancel")) ||
        isOn(properties.get("closeButton"));
      const closing = dismissed ? "" : ", closeButton: true";
      const timer = held?.value
        ? `closes after duration: ${source.getText(held)}`
        : "closes on a timer";
      const advice = `${held ? "Write" : "Add"} duration: Infinity${dismissed ? "" : " and closeButton: true"}`;
      report({
        fix:
          dismissed || !properties.has("closeButton")
            ? keepOpen(call, properties, held, closing)
            : undefined,
        message: `${lead} ${timer}, so ${lost}. ${advice} so it stays until dismissed.`,
        node: call,
      });
    };

    const checkCall = (call: Node, method: string) => {
      const options = call.arguments?.[1];
      const properties = options
        ? propertiesOf(options)
        : new Map<string, Node>();
      const duration = properties?.get("duration");
      const held = valueNode(duration);
      if (
        !properties ||
        (duration &&
          !(held?.type === "Literal" && typeof held.value === "number"))
      ) {
        return;
      }
      const kept =
        method === "custom" || timerMatters(properties)
          ? null
          : (carried(properties) ??
            (errors && method === "error" ? ERROR : null));
      if (kept) {
        reportKept(call, properties, held, kept);
      } else {
        checkLength(held, false, (text) => `duration: ${text}`);
      }
    };

    const checkToaster = (node: Node) => {
      const name = elementOf(node);
      if (
        name?.type !== "JSXIdentifier" ||
        !toasters.has(nameOf(name) ?? "") ||
        hasSpread(node)
      ) {
        return;
      }
      const options = attributeOf(node, "toastOptions");
      const properties = options
        ? propertiesOf(expressionOf(options))
        : new Map<string, Node>();
      if (!properties) {
        return;
      }
      const inner = properties.get("duration");
      const duration = attributeOf(node, "duration");
      if (inner) {
        checkLength(valueNode(inner), true, (text) => `duration: ${text}`);
      } else if (duration) {
        checkLength(
          expressionOf(duration),
          true,
          (text) => `duration={${text}}`,
        );
      } else {
        report({
          fix: (fixer: Fixer) =>
            fixer.replaceTextRange(
              [endOf(name), endOf(name)],
              " duration={5000}",
            ),
          message: `<${nameOf(name) ?? ""}> sets no duration, so every toast closes after sonner's default 4 seconds, before most people finish reading. Add duration={5000}.`,
          node,
        });
      }
    };

    return {
      CallExpression(node: Node) {
        const { callee } = node;
        const member = callee?.type === "MemberExpression" && !callee.computed;
        const object = member ? callee.object : callee;
        const method = member ? (lastName(callee) ?? "") : "toast";
        if (
          object?.type === "Identifier" &&
          toasts.has(nameOf(object) ?? "") &&
          !isShadowed(object) &&
          TIMED.has(method)
        ) {
          checkCall(node, method);
        }
      },
      JSXOpeningElement: checkToaster,
      Program(program: Node) {
        toasts = sonnerNames(program, "toast");
        toasters = sonnerNames(program, "Toaster");
      },
    };
  },
);
