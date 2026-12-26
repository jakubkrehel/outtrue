import { posix } from "node:path";
import { type Node, type Visitor } from "../lib/ast.ts";
import { folders, list } from "../lib/options.ts";
import {
  isUnder,
  ICON_FOLDER,
  EXPORTS_COMPONENT,
  JSX_FILE,
} from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const HOOK = /^use[\dA-Z_-]/;

const VERSION = /^(?:old|v\d+)$/;

export const primitiveNaming = ratcheted(
  {
    banned: list([
      "home",
      "landing",
      "pricing",
      "checkout",
      "dashboard",
      "pro",
      "premium",
      "primary",
      "secondary",
      "large",
      "small",
      "old",
      "v2",
    ]),
    primitives: folders("design-system/components"),
  },
  ({
    file,
    isTest,
    options: { banned, primitives },
    report,
    source,
  }): Visitor => {
    if (!isUnder(file, primitives) || isTest) {
      return {};
    }
    const isIcon = ICON_FOLDER.test(file);
    const isBanned = (word: string) =>
      banned.includes(word.toLowerCase()) &&
      (!isIcon || VERSION.test(word.toLowerCase()));
    return {
      Program(program: Node) {
        const base = posix.basename(file).replace(/\..+$/, "");
        if (
          HOOK.test(base) ||
          !(JSX_FILE.test(file) || EXPORTS_COMPONENT.test(source.getText()))
        ) {
          return;
        }
        const separator = /[-_]/.exec(base)?.[0] ?? "";
        const words = base
          .replaceAll(/([a-z\d])([A-Z])/g, "$1-$2")
          .split(/[-_]/);
        const found = words.filter(isBanned);
        if (found.length === 0) {
          return;
        }
        const kept = words.filter((word) => !isBanned(word)).join(separator);
        report({
          message: `${base} is named after a page or a variant: ${found.join(", ")}. Name the primitive for what it is${kept ? `, ${kept},` : ""} and move the variant into a prop.`,
          node: program,
        });
      },
    };
  },
);
