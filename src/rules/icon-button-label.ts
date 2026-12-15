import { join } from "node:path";
import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  type Node,
  openingOf,
  rootOf,
  stringOf,
  valueNode,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  classStrings,
  constantsOf,
  tokenFix,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  childElements,
  expressionOf,
  hasSpread,
  hasText,
  holders,
  NAMING,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { importedFrom } from "../lib/imports.ts";
import { list, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindVersion } from "../lib/tailwind.ts";

const INTERACTIVE = new Set(["a", "button", "summary"]);

const DISPLAY =
  /^(?:block|contents|flow-root|list-item|(?:inline-)?(?:flex|grid|table)|inline(?:-block)?|table-(?:caption|cell|column(?:-group)?|row(?:-group)?|(?:footer|header)-group)|\[display:.+\])$/;

const SIZES = ["xs", "sm", "md", "lg", "xl"];

const ARBITRARY = /^min-\[(.+)\]$/;

const DECORATION = /^(?:class|className|key|style|data-.+)$/;

interface Hiding {
  below: string;
  fix: string;
  token: string;
}

function rank(variant: string) {
  const wide = /^(\d+)xl$/.exec(variant)?.[1];
  const index = wide ? SIZES.length + Number(wide) - 2 : SIZES.indexOf(variant);
  return index === -1 ? undefined : index;
}

function shownFrom(tokens: string[]): Hiding | null {
  const shows = tokens
    .filter((token) => DISPLAY.test(utilityOf(token)))
    .map(variantsOf);
  if (shows.length === 0) {
    return { below: "", fix: "sr-only", token: "hidden" };
  }
  const [only] = shows;
  const arbitrary = ARBITRARY.exec(only?.[0] ?? "")?.[1];
  if (shows.length === 1 && only?.length === 1 && arbitrary) {
    return {
      below: arbitrary,
      fix: `max-[${arbitrary}]:sr-only`,
      token: "hidden",
    };
  }
  const points = shows.map((variants) =>
    variants.length === 1 ? (variants[0] ?? "") : "",
  );
  const first = points.toSorted((a, b) => (rank(a) ?? 0) - (rank(b) ?? 0))[0];
  return first !== undefined &&
    points.every((point) => rank(point) !== undefined)
    ? { below: first, fix: `max-${first}:sr-only`, token: "hidden" }
    : null;
}

function hidingOf(tokens: string[]): Hiding | "visible" | null {
  const hides = tokens.filter((token) => utilityOf(token) === "hidden");
  const [token = "", ...more] = hides;
  const [variant, ...chained] = variantsOf(token);
  if (tokens.some((each) => /^(?:not-)?sr-only$/.test(utilityOf(each)))) {
    return null;
  }
  if (hides.length === 0) {
    return "visible";
  }
  if (more.length > 0) {
    return null;
  }
  if (variant === undefined) {
    return token === "hidden" ? shownFrom(tokens) : null;
  }
  const below = /^max-(.+)$/.exec(variant)?.[1]?.replace(/^\[(.+)\]$/, "$1");
  return below &&
    chained.length === 0 &&
    token === `${variant}:hidden` &&
    !showsWithin(tokens, below)
    ? { below, fix: `${variant}:sr-only`, token }
    : null;
}

function showsWithin(tokens: string[], below: string) {
  const reach = rank(below);
  return tokens.some((token) => {
    const variants = variantsOf(token);
    if (!DISPLAY.test(utilityOf(token)) || variants.length === 0) {
      return false;
    }
    const from = variants.length === 1 ? rank(variants[0] ?? "") : undefined;
    return from === undefined || reach === undefined || from < reach;
  });
}

function widthOf(below: string) {
  return below === "" ? Number.POSITIVE_INFINITY : rank(below);
}

function hidesSmallest(token: string) {
  const variants = variantsOf(token);
  return (
    utilityOf(token) === "hidden" &&
    (variants.length === 0 ||
      (variants.length === 1 && variants[0]?.startsWith("max-") === true))
  );
}

function isCovered(opening: Node, text: Hiding) {
  const reach = widthOf(text.below);
  return [opening, ...holders(opening)].some((holder) => {
    const tokens = certainClasses(holder, CLASS_FUNCTIONS) ?? [];
    if (!tokens.some(hidesSmallest)) {
      return false;
    }
    const own = hidingOf(tokens);
    const from =
      typeof own === "object" && own !== null ? widthOf(own.below) : undefined;
    return from === undefined || reach === undefined || from >= reach;
  });
}

function isDecoration(opening: Node) {
  return (opening.attributes ?? []).every(
    (attribute) =>
      attribute.type === "JSXAttribute" &&
      DECORATION.test(attributeName(attribute) ?? ""),
  );
}

function hidingIn(child: Node): Hiding | "decoration" | "visible" | null {
  const opening = openingOf(child);
  if (
    !opening ||
    !tagOf(opening) ||
    attributeOf(opening, "aria-hidden") ||
    attributeOf(opening, "hidden")
  ) {
    return null;
  }
  if (!hasText(child)) {
    return isDecoration(opening) && (child.children ?? []).length === 0
      ? "decoration"
      : null;
  }
  const classes = certainClasses(opening, CLASS_FUNCTIONS);
  return classes ? hidingOf(classes) : null;
}

function hiddenText(children: Node[]) {
  const found = children.map((child) => ({ child, hiding: hidingIn(child) }));
  const hidden = found.filter(
    (each): each is { child: Node; hiding: Hiding } =>
      typeof each.hiding === "object" && each.hiding !== null,
  );
  const [only] = hidden;
  return hidden.length === 1 &&
    found.every(({ hiding }) => hiding !== null && hiding !== "visible")
    ? only
    : undefined;
}

function fixOf(opening: Node, { fix, token }: Hiding) {
  const strings = classStrings(
    valueNode(classAttribute(opening)),
    constantsOf(opening),
  ).filter(({ text }) => tokensOf(text).includes(token));
  const [held] = strings;
  return strings.length === 1 && held
    ? tokenFix(held, { [token]: fix })
    : undefined;
}

function lacksMaxVariants(root: string, file: string) {
  const [major, minor = 0] = tailwindVersion(join(root, file)) ?? [];
  return major === undefined || major < 3 || (major === 3 && minor < 2);
}

function plain(name: string) {
  return name.replaceAll("-", "").toLowerCase();
}

function isHidden(opening: Node) {
  const hidden = attributeOf(opening, "aria-hidden");
  const value = expressionOf(hidden);
  const exposed =
    (value?.type === "Literal" && value.value === false) ||
    textOf(hidden) === "false";
  return hidden !== undefined && !exposed;
}

function isSilent(opening: Node) {
  const as = textOf(attributeOf(opening, "as"));
  return isHidden(opening) || (as !== null && !INTERACTIVE.has(as));
}

function isTag(element: Node, tag: string) {
  const opening = openingOf(element);
  return opening && tagOf(opening) === tag;
}

function hasTitle(element: Node) {
  return (
    isTag(element, "svg") &&
    (childElements(element) ?? []).some((child) => isTag(child, "title"))
  );
}

function isEmpty(attribute: Node) {
  const value = expressionOf(attribute);
  if (!value) {
    return !Array.isArray(attribute.value) || attribute.value.length === 0;
  }
  if (
    value.type === "Literal" ||
    value.type === "SvelteLiteral" ||
    value.type === "VLiteral"
  ) {
    return (stringOf(value) ?? "").trim() === "";
  }
  if (value.type === "TemplateLiteral" && !value.expressions?.length) {
    return (value.quasis ?? []).every(
      (quasi) => (cookedOf(quasi) ?? "").trim() === "",
    );
  }
  return false;
}

export const iconButtonLabel = ratcheted(
  {
    components: list(["Button"]),
    icons: string("^Icon|Icon$|^svg$"),
    labels: list(NAMING),
    libraries: list([
      "lucide-react",
      "@heroicons/react",
      "@phosphor-icons/react",
      "@radix-ui/react-icons",
      "@tabler/icons-react",
      "@remixicon/react",
      "react-icons",
    ]),
  },
  ({
    file,
    options: { components, icons, labels, libraries },
    project: { alias, root },
    report,
  }) => {
    const icon = new RegExp(icons);
    const accepted = new Set(labels.map(plain));
    const { collect, sources } = importedFrom(libraries, file, alias, root);
    let legacy: boolean | undefined;
    const isIcon = (element: Node | undefined) =>
      icon.test(elementName(element)) || sources.has(rootOf(element) ?? "");
    const labelsOf = (opening: Node) =>
      (opening.attributes ?? []).filter((attribute) =>
        accepted.has(plain(attributeName(attribute) ?? "")),
      );
    const isNamed = (child: Node) => {
      const opening = openingOf(child);
      return (
        opening &&
        !isHidden(opening) &&
        (labelsOf(opening).some((attribute) => !isEmpty(attribute)) ||
          hasTitle(child))
      );
    };
    return {
      ImportDeclaration: collect,
      JSXElement(node: Node) {
        const opening = openingOf(node);
        const name = opening ? elementName(elementOf(opening)) : "";
        if (!(opening && components.includes(name)) || isSilent(opening)) {
          return;
        }
        const rendered = expressionOf(attributeOf(opening, "render"));
        const targets = rendered?.openingElement
          ? [opening, rendered.openingElement]
          : [opening];
        const given = targets.flatMap(labelsOf);
        if (
          targets.some(hasSpread) ||
          given.some((attribute) => !isEmpty(attribute))
        ) {
          return;
        }
        const content = childElements(node) ?? [];
        if (content.length === 0 || content.some(isNamed)) {
          return;
        }
        const rest = content.filter((child) => {
          const tag = openingOf(child);
          return !tag || !isIcon(elementOf(tag));
        });
        if (rest.length === 0) {
          const empty = attributeName(given[0]) ?? "label";
          report({
            message:
              given.length > 0
                ? `<${name}> holds only an icon and its ${empty} is empty, so a screen reader has nothing to announce. Write the action in the ${plain(empty) === "arialabel" ? empty : "aria-label"}.`
                : `<${name}> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.`,
            node: opening,
          });
          return;
        }
        const hidden = rest.length < content.length && hiddenText(rest);
        if (!hidden) {
          return;
        }
        const { child, hiding } = hidden;
        const childOpening = openingOf(child);
        if (
          (hiding.below && (legacy ??= lacksMaxVariants(root, file))) ||
          isCovered(opening, hiding)
        ) {
          return;
        }
        const where = hiding.below ? ` below ${hiding.below}` : "";
        report({
          fix: childOpening && fixOf(childOpening, hiding),
          message: `<${name}> has no accessible name${where}, since ${hiding.token} removes its text from screen readers too. Write ${hiding.fix} in place of ${hiding.token}.`,
          node: opening,
        });
      },
    };
  },
  "elements",
);
