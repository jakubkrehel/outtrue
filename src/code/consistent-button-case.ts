import {
  elementName,
  elementOf,
  type Node,
  stringOf,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS } from "../lib/classes.ts";
import {
  attributeOf,
  childElements,
  isOn,
  textOf,
  writtenClasses,
  writtenText,
} from "../lib/elements.ts";
import { list, option, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

type Case = "sentence" | "title";

const SMALL = new Set(
  "a an and as at but by for from in into nor of off on onto or out over per the to up via vs with".split(
    " ",
  ),
);

const PARTICLES = new Set([
  "away",
  "back",
  "down",
  "in",
  "off",
  "on",
  "out",
  "over",
  "up",
]);

const PHRASAL = new Set(
  "back carry cash check clean come cool drop fill follow go hand log look move opt pick plug power roll scroll set shut sign speed start sum take top turn wake warm zoom".split(
    " ",
  ),
);

const VERBS = new Set(
  `accept activate add allow apply approve archive assign attach back block browse build buy cancel change check choose claim clear close collapse configure confirm connect contact continue copy create customize deactivate decline delete deny deploy disable disconnect discard dismiss download duplicate edit enable end explore export filter find finish follow generate get go hide import install invite join keep learn leave load log manage mark merge move new open pause pay pin play post preview print publish read redeem refresh regenerate reject reload remove rename reply report request resend reset restore resume retry review revoke run save schedule search see select send set share show sign skip sort start stop submit subscribe switch sync test toggle transfer try turn undo unarchive unpin unsubscribe update upgrade upload use verify view visit watch`.split(
    " ",
  ),
);

const WORDS = new Set(
  `about access account accounts action actions activity address again alert alerts all analytics another answer anyway app apps archive article articles asset assets attachment attachments audience avatar backup balance billing board boards bookmark bookmarks branch budget budgets calendar campaign campaigns card cards cart category categories change changes channel channels chart charts chat chats checkout code collection collections column columns comment comments component components configuration connection contact contacts content conversation conversations copy credentials credit current custom customer customers dashboard data database date default deployment deployments description details device devices dialog directory discussion document documents domain domains draft drafts drawer email emails entry environment event events everything expense expenses export feature features feed feedback field fields file files filter filters folder folders form forms free full group groups guide help here history home image images import inbox info integration integrations invitation invitations invite invites invoice invoices issue issues it item items key keys label labels later layout library link links list lists location log logs me member members menu message messages method methods modal mode more my name new next note notes notification notifications now number options order orders organization overview owner page pages password payment payments people permissions phone photo photos picture plan plans popover post posts preferences preview previous price pricing private product products profile profiles project projects public question questions receipt record records recent reply report reports repository request requests response result results review reviews role roles row rows rule rules schedule screen script search section security selected selection server service session sessions settings setup share sheet shortcut sidebar site size source space started status step steps storage submission subscription summary support table tab tabs tag tags task tasks team teams template templates theme this thread ticket tickets time timeline title toast token tokens tool tools topic transaction transactions trial tutorial update updates upgrade upload url us usage user users version video videos view views wallet webhook webhooks website widget workflow workspace workspaces your`.split(
    " ",
  ),
);

const PLACEHOLDER = /^(?:choose|pick|select) (?:a|an|the|your) /i;

const WRAPPERS = new Set(["b", "em", "span", "strong"]);

const ICON = /^Icon|Icon$|^svg$/;

interface Label {
  kind: Case;
  node: Node;
  text: string;
}

function lettersOf(word: string) {
  return word.replaceAll(/[^\p{L}'’]/gu, "");
}

function isName(word: string) {
  return (
    (word.length > 1 && word === word.toUpperCase()) ||
    /\p{Ll}\p{Lu}/u.test(word)
  );
}

function isDecoration(held: Node | undefined): boolean {
  if (held?.type === "JSXElement") {
    const opening = held.openingElement;
    const hidden = opening && attributeOf(opening, "aria-hidden");
    return (
      (held.children ?? []).length === 0 ||
      (opening !== undefined &&
        (ICON.test(elementName(elementOf(opening))) ||
          (isOn(hidden) && textOf(hidden) !== "false")))
    );
  }
  if (held?.type === "LogicalExpression") {
    return held.operator === "&&" && isDecoration(held.right);
  }
  if (held?.type === "ConditionalExpression") {
    return [held.consequent, held.alternate].every(
      (branch) =>
        (branch?.type === "Literal" && branch.value === null) ||
        isDecoration(branch),
    );
  }
  return false;
}

function isVisible(opening: Node) {
  const classes = writtenClasses(opening, CLASS_FUNCTIONS);
  return classes !== null && !classes.includes("sr-only");
}

function labelOf(element: Node) {
  const parts: string[] = [];
  let wrapped = 0;
  let decorated = false;
  const add = (text: string | null) => {
    if (text === null || (decorated && text.trim() !== "")) {
      return false;
    }
    parts.push(text);
    return true;
  };
  for (const child of element.children ?? []) {
    const held =
      child.type === "JSXExpressionContainer" ? child.expression : child;
    const opening = held?.type === "JSXElement" ? held.openingElement : null;
    if (held?.type === "JSXText" || held?.type === "Literal") {
      if (!add(stringOf(held))) {
        return null;
      }
    } else if (
      opening &&
      WRAPPERS.has(elementName(elementOf(opening))) &&
      isVisible(opening)
    ) {
      wrapped += 1;
      if (wrapped > 1 || !add(writtenText(held ?? child))) {
        return null;
      }
    } else if (held?.type !== "JSXEmptyExpression") {
      if (!isDecoration(held)) {
        return null;
      }
      decorated = parts.join("").trim() !== "";
    }
  }
  return parts.join("").replaceAll(/\s+/g, " ").trim();
}

function wordsOf(text: string) {
  return text.split(" ").filter((word) => /\p{L}/u.test(word));
}

function isConsidered(all: string[], index: number) {
  const word = lettersOf(all[index] ?? "");
  const letters = word.toLowerCase();
  return (
    letters !== "" &&
    !isName(word) &&
    !(isName(lettersOf(all[index - 1] ?? "")) && /^\p{Lu}/u.test(word)) &&
    (!SMALL.has(letters) ||
      (index === 1 &&
        PHRASAL.has(lettersOf(all[0] ?? "").toLowerCase()) &&
        PARTICLES.has(letters)))
  );
}

function caseOf(text: string, words: Set<string>): Case | null {
  const all = wordsOf(text);
  const last = lettersOf(all.at(-1) ?? "").toLowerCase();
  if (PLACEHOLDER.test(text) || (SMALL.has(last) && !PARTICLES.has(last))) {
    return null;
  }
  const first = lettersOf(all[0] ?? "");
  const considered = all
    .slice(1)
    .filter((_, index) => isConsidered(all, index + 1))
    .map(lettersOf);
  const upper = considered.filter((word) => /^\p{Lu}/u.test(word));
  if (!/^\p{Lu}/u.test(first) || considered.length === 0) {
    return null;
  }
  if (upper.length === 0) {
    return "sentence";
  }
  return upper.length === considered.length &&
    VERBS.has(first.toLowerCase()) &&
    upper.every(
      (word) =>
        PARTICLES.has(word.toLowerCase()) || words.has(word.toLowerCase()),
    )
    ? "title"
    : null;
}

function rewritten(text: string, kind: Case) {
  const all = wordsOf(text);
  let index = -1;
  return text
    .split(" ")
    .map((word) => {
      if (!/\p{L}/u.test(word)) {
        return word;
      }
      index += 1;
      const considered = index > 0 && isConsidered(all, index);
      if (kind === "sentence") {
        return considered
          ? word.replace(/\p{Ll}/u, (letter) => letter.toUpperCase())
          : word;
      }
      const letters = lettersOf(word);
      return considered ||
        (index > 0 && !isName(letters) && SMALL.has(letters.toLowerCase()))
        ? word.replace(/\p{Lu}/u, (letter) => letter.toLowerCase())
        : word;
    })
    .join(" ");
}

export const consistentButtonCase = ratcheted(
  {
    buttons: string(
      "^(?:button|Button|[A-Z]\\w*Button|AlertDialogAction|AlertDialogCancel)$",
    ),
    case: option<Case>({ enum: ["sentence", "title"], type: "string" })(),
    words: list([]),
  },
  ({ options, report }): Visitor => {
    const button = new RegExp(options.buttons);
    const words = new Set([
      ...WORDS,
      ...options.words.map((word) => word.toLowerCase()),
    ]);
    const labels: Label[] = [];
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        if (!opening || !button.test(elementName(elementOf(opening)))) {
          return;
        }
        const role = attributeOf(opening, "role");
        const [only, ...rest] = childElements(node) ?? [];
        const merged =
          only && rest.length === 0 && isOn(attributeOf(opening, "asChild"))
            ? only
            : null;
        if (
          (role && textOf(role) !== "button") ||
          (merged?.openingElement &&
            button.test(elementName(elementOf(merged.openingElement))))
        ) {
          return;
        }
        const text = labelOf(merged ?? node);
        const kind = text ? caseOf(text, words) : null;
        if (text && kind) {
          labels.push({ kind, node: opening, text });
        }
      },
      "Program:exit"() {
        const kinds = new Map(labels.map(({ kind, text }) => [text, kind]));
        const count = (kind: Case) =>
          [...kinds.values()].filter((each) => each === kind).length;
        const policy =
          options.case ??
          (count("title") > count("sentence") ? "title" : "sentence");
        const example = labels.find(({ kind }) => kind === policy)?.text;
        if (!options.case && !example) {
          return;
        }
        for (const { kind, node, text } of labels) {
          if (kind === policy) {
            continue;
          }
          const reason = options.case
            ? `this project writes buttons in ${policy} case`
            : count(policy) > 1
              ? `the other buttons in this file, such as "${example}", are in ${policy} case`
              : `"${example}" on another button in this file is in ${policy} case`;
          report({
            message: `"${text}" is in ${kind} case, and ${reason}. Write "${rewritten(text, kind)}".`,
            node,
          });
        }
      },
    };
  },
);
