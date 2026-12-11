import {
  elementName,
  elementOf,
  type Fixer,
  type Node,
  type Visitor,
} from "../lib/ast.ts";
import {
  COPY_ATTRIBUTES,
  copySites,
  copyText,
  NOT_COPY,
  TOAST_CALLS,
  written,
} from "../lib/copy.ts";
import { holders, writtenText } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { plain } from "../lib/text.ts";

const BARE =
  /\bare you (?:absolutely |really |completely |totally |100% )?sure\s*\?/i;

const CONFIRMS = /confirm|dialog|drawer|modal|popover/i;

const PARTS = /(?:Action|Cancel|Close)$/;

const BUTTONS = /^(?:button|.*(?:Button|Action|Cancel|Close))$/;

const NO = /\bno\b/i;

function called(opening: Node) {
  return elementName(elementOf(opening));
}

export const confirmationNamesAction = ratcheted(
  {
    attributes: list(COPY_ATTRIBUTES),
    calls: list(TOAST_CALLS),
    dialogs: list(["AlertDialog"]),
    generic: list([
      "confirm",
      "continue",
      "no",
      "ok",
      "okay",
      "proceed",
      "sure",
      "yes",
    ]),
    skip: list(NOT_COPY),
  },
  ({
    options: { attributes, calls, dialogs, generic, skip },
    report,
    source,
  }): Visitor => {
    const labels = new Set(generic.map(plain));
    const isDialog = (name: string) =>
      dialogs.some((fragment) => name.includes(fragment));
    const isSurface = (name: string) =>
      (isDialog(name) && !dialogs.includes(name) && !name.endsWith("Root")) ||
      /Dialog.*(?:Content|Popup)$/.test(name);
    const inDialog = (opening: Node) => {
      const names = holders(opening).map(called);
      return (
        names.some(isDialog) &&
        names.some(isSurface) &&
        !names.some((name) => name.endsWith("Trigger"))
      );
    };
    const asks = (node: Node) => {
      for (let holder = node.parent; holder; holder = holder.parent) {
        const name = holder.openingElement ? called(holder.openingElement) : "";
        if (CONFIRMS.test(name) || isDialog(name)) {
          return true;
        }
      }
      return false;
    };
    const cancelFix = (element: Node) => {
      const held = (element.children ?? []).flatMap((child) => {
        const text =
          child.type === "JSXExpressionContainer" ? child.expression : child;
        return text && NO.test(copyText(text) ?? "") ? [text] : [];
      });
      const [child] = held;
      const raw = child && held.length === 1 ? written(child, source) : null;
      const found = raw ? NO.exec(raw.text)?.[0] : undefined;
      if (!raw || found === undefined) {
        return undefined;
      }
      let cancel = "Cancel";
      if (found === "NO") {
        cancel = "CANCEL";
      } else if (found === "no") {
        cancel = "cancel";
      }
      const fixed = raw.text.replace(NO, cancel);
      return (fixer: Fixer) => fixer.replaceTextRange(raw.range, fixed);
    };
    return {
      ...copySites({ attributes, calls, skip }, (node, text, toast) => {
        const found = BARE.exec(text)?.[0];
        if (found && (toast || asks(node))) {
          report({
            message: `"${found}" names neither the action nor what it acts on, so it can't be answered without reading the rest. Ask about both, such as "Delete 'Q3 report'?".`,
            node,
          });
        }
      }),
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const name = opening ? called(opening) : "";
        const isPart = isDialog(name) && PARTS.test(name);
        const text = writtenText(node);
        if (
          !opening ||
          text === null ||
          !labels.has(plain(text)) ||
          !(isPart || (BUTTONS.test(name) && inDialog(opening)))
        ) {
          return;
        }
        const [parent] = holders(opening);
        const around = parent ? called(parent) : "";
        const cancels =
          name.endsWith("Cancel") ||
          (isDialog(around) && around.endsWith("Cancel"));
        if (cancels) {
          const no = plain(text) === "no";
          report({
            fix: no ? cancelFix(node) : undefined,
            message: `"${text}" on the cancel button ${no ? "answers a question instead of naming the action" : "doesn't say what it does"}. Write "Cancel".`,
            node: opening,
          });
          return;
        }
        report({
          message: `"${text}" doesn't say what the button does. Name the action and its object, such as "Delete project".`,
          node: opening,
        });
      },
    };
  },
);
