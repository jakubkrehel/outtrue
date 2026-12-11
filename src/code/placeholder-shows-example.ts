import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, expressionOf, holders, textOf } from "../lib/elements.ts";
import { string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const INSTRUCTION =
  /^(?:please\s+)?(?:enter|type|input|insert|provide|fill\s+(?:in|out)|write|specify|key\s+in)\s+(?!of\b)\S/i;

const VERB = String.raw`^(?:please\s+)?(?:enter|type|input|insert|provide|write|specify)\s+`;

const INVITATION = new RegExp(
  `${VERB}(?:here\\b|something|anything|to\\b|[/@#:](?:\\s|$)|(?:(?:a|an|any|some|the|your)\\s+)?(?:text|message|comment|reply|note|response|answer|question|thought|feedback|prompt)s?\\b)`,
  "i",
);

const TEXT_TYPES = new Set([
  "email",
  "number",
  "password",
  "tel",
  "text",
  "url",
]);

const BY_TYPE: Record<string, string> = {
  email: "name@example.com",
  tel: "+1 555 0100",
  url: "https://example.com",
};

const BY_NOUN: [RegExp, string][] = [
  [/\be-?mail\b/i, "name@example.com"],
  [/\b(?:url|website|web address|link)\b/i, "https://example.com"],
  [/\bdomain\b/i, "example.com"],
  [/\b(?:phone|mobile|telephone)\b/i, "+1 555 0100"],
  [/\b(?:user ?name|handle)\b/i, "janedoe"],
  [/\bfirst name\b/i, "Jane"],
  [/\b(?:last name|surname)\b/i, "Doe"],
  [new RegExp(`${VERB}(?:your\\s+)?(?:full\\s+)?name$`, "i"), "Jane Doe"],
  [/\b(?:amount|price|cost)\b/i, "0.00"],
  [/\b(?:hex|colou?r)\b/i, "#3B82F6"],
  [
    new RegExp(
      `${VERB}(?:(?:the|your)\\s+)?(?:(?:verification|one-time|confirmation|security|authentication|login|\\d+-digit)\\s+)?code\\b`,
      "i",
    ),
    "000000",
  ],
];

function typesOf(opening: Node) {
  const type = attributeOf(opening, "type");
  const held = expressionOf(type);
  if (type === undefined) {
    return ["text"];
  }
  if (held?.type === "ConditionalExpression") {
    const branches = [held.consequent, held.alternate].map((branch) =>
      branch?.type === "Literal" && typeof branch.value === "string"
        ? branch.value
        : "",
    );
    return branches;
  }
  return [textOf(type) ?? ""];
}

function exampleOf(placeholder: string, type: string) {
  return (
    BY_TYPE[type] ??
    BY_NOUN.find(([noun]) => noun.test(placeholder))?.[1] ??
    null
  );
}

export const placeholderShowsExample = ratcheted(
  {
    exclude: string(
      "Search|Command|Combo[bB]ox|Select|Auto[cC]omplete|Mention|Chat|Prompt|Message",
    ),
    inputs: string(String.raw`^(?:input|(?:[A-Z]\w*\.)?(?:[A-Z]\w*)?Input)$`),
  },
  ({ options: { exclude, inputs }, report }): Visitor => {
    const input = new RegExp(inputs);
    const excluded = new RegExp(exclude);
    return {
      JSXOpeningElement(node: Node) {
        const name = elementName(elementOf(node));
        const attribute = attributeOf(node, "placeholder");
        const placeholder = textOf(attribute)?.trim() ?? "";
        const types = typesOf(node);
        if (
          !attribute ||
          !input.test(name) ||
          [node, ...holders(node)].some((each) =>
            excluded.test(elementName(elementOf(each))),
          ) ||
          attributeOf(node, "role") ||
          !types.every((type) => TEXT_TYPES.has(type)) ||
          !INSTRUCTION.test(placeholder) ||
          INVITATION.test(placeholder) ||
          /search/i.test(placeholder)
        ) {
          return;
        }
        const quoted = `placeholder="${placeholder}" is an instruction that disappears as soon as someone types`;
        const label = "label the field if the placeholder was its only name";
        if (
          types.includes("password") ||
          /\bpass(?:word|code|phrase)\b/i.test(placeholder)
        ) {
          report({
            message: `${quoted}, and a password has no example to show. Remove the placeholder, and ${label}.`,
            node: attribute,
          });
          return;
        }
        const example = exampleOf(placeholder, types[0] ?? "text");
        report({
          message: example
            ? `${quoted}. Show an example of the value instead, such as placeholder="${example}", and ${label}.`
            : `${quoted}. Show an example of the value in the format the field accepts instead, and ${label}.`,
          node: attribute,
        });
      },
    };
  },
);
