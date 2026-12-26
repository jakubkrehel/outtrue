import { isAriaHidden } from "../lib/accessibility.ts";
import {
  cookedOf,
  elementName,
  elementOf,
  type Node,
  stringOf,
  type Visitor,
} from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  isMerged,
  isNamed,
  isOn,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { list, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { plain } from "../lib/text.ts";

const SECTIONS = new Set([
  "about",
  "article",
  "articles",
  "blob",
  "blog",
  "content",
  "create",
  "doc",
  "docs",
  "documentation",
  "edit",
  "en",
  "faq",
  "guide",
  "guides",
  "help",
  "home",
  "index",
  "main",
  "new",
  "page",
  "pages",
  "post",
  "posts",
  "section",
  "top",
  "tree",
  "view",
  "watch",
  "www",
]);

const QUESTION = /^what (?:is|are) (?:(?:an?|the) )?/i;

function decoded(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function topicOf(href: string | null, texts: string[]) {
  if (!href || /^(?!https?:)[a-z][\d+.a-z-]*:/i.test(href)) {
    return null;
  }
  const [rest = "", fragment = ""] = href
    .replace(/^(?:https?:)?\/\/[^#/?]*/i, "")
    .split("#");
  const path = rest.split("?")[0] ?? "";
  for (const part of [fragment, ...path.split("/").toReversed()]) {
    const words = decoded(part)
      .replace(/\.[\da-z]+$/i, "")
      .split(/[\s+_-]+/)
      .filter((word) => /^\p{L}+$/u.test(word))
      .join(" ")
      .replace(/^(?:about|introducing) /i, "");
    const topic = words.replace(QUESTION, "");
    if (
      topic.replaceAll(" ", "").length > 2 &&
      topic.split(" ").length <= 4 &&
      !SECTIONS.has(topic.toLowerCase()) &&
      !texts.includes(plain(topic))
    ) {
      return words;
    }
  }
  return null;
}

function hrefOf(opening: Node) {
  const written = attributeOf(opening, "href") ?? attributeOf(opening, "to");
  const held = expressionOf(written);
  if (held?.type === "TemplateLiteral" && held.expressions?.length === 0) {
    return cookedOf(held.quasis?.[0] ?? { type: "" }) ?? null;
  }
  return textOf(written);
}

function capitalized(words: string) {
  return words.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
}

function exampleOf(text: string, href: string | null, texts: string[]) {
  const topic = topicOf(href, texts);
  if (!topic) {
    return "Read the billing docs";
  }
  if (QUESTION.test(topic)) {
    return `${capitalized(topic)}?`;
  }
  if (/\bmore$/.test(plain(text))) {
    return `${text.replace(/[^\p{L}]+$/u, "")} about ${topic}`;
  }
  return capitalized(topic);
}

function isIcon(element: Node, icon: RegExp) {
  const opening = element.openingElement;
  if (!opening || hasSpread(opening) || isNamed(opening)) {
    return false;
  }
  return (
    isAriaHidden(opening) ||
    (tagOf(opening) === "img" && textOf(attributeOf(opening, "alt")) === "") ||
    (icon.test(elementName(elementOf(opening))) &&
      !(element.children ?? []).some(
        (child) =>
          child.openingElement !== undefined &&
          tagOf(child.openingElement) === "title",
      ))
  );
}

function linkText(element: Node, icon: RegExp) {
  const parts: string[] = [];
  for (const child of element.children ?? []) {
    const held =
      child.type === "JSXExpressionContainer" ? child.expression : child;
    const text =
      held?.type === "JSXText" || held?.type === "Literal"
        ? stringOf(held)
        : null;
    if (text !== null) {
      parts.push(text);
    } else if (
      held?.type !== "JSXEmptyExpression" &&
      !(held?.type === "JSXElement" && isIcon(held, icon))
    ) {
      return null;
    }
  }
  return parts.join("").replaceAll(/\s+/g, " ").trim();
}

function linkOf(opening: Node, links: string[]): Node | null {
  if (
    links.includes(elementName(elementOf(opening))) ||
    (!tagOf(opening) && attributeOf(opening, "href"))
  ) {
    return opening;
  }
  const rendered = expressionOf(attributeOf(opening, "render"));
  const inner = rendered?.openingElement;
  return rendered?.type === "JSXElement" &&
    inner &&
    (tagOf(inner) === "a" || linkOf(inner, links))
    ? inner
    : null;
}

export const descriptiveLinkText = ratcheted(
  {
    icons: string("^Icon|Icon$|^svg$|Arrow|Caret|Chevron|ExternalLink"),
    links: list(["a", "Link"]),
    texts: list(["click here", "here", "learn more", "more", "read more"]),
  },
  ({ options: { icons, links, texts }, report }): Visitor => {
    const icon = new RegExp(icons);
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const link = opening ? linkOf(opening, links) : null;
        const text = linkText(node, icon);
        if (
          !opening ||
          !link ||
          (opening === link &&
            tagOf(opening) === "a" &&
            !attributeOf(opening, "href") &&
            !attributeOf(opening, "role") &&
            !attributeOf(opening, "render") &&
            !isMerged(opening)) ||
          text === null ||
          !texts.includes(plain(text)) ||
          [opening, link].some(
            (each) =>
              hasSpread(each) ||
              isNamed(each) ||
              isAriaHidden(each) ||
              isOn(attributeOf(each, "hidden")),
          )
        ) {
          return;
        }
        report({
          message: `A link that reads "${text}" says nothing about where it goes, and screen-reader users move through a list of the page's links. Name the destination, such as "${exampleOf(text, hrefOf(link) ?? hrefOf(opening), texts)}".`,
          node: opening,
        });
      },
    };
  },
);
