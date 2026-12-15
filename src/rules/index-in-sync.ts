import { existsSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { type Node, type Visitor } from "../lib/ast.ts";
import { readFresh } from "../lib/files.ts";
import { boolean, folders, list, string } from "../lib/options.ts";
import {
  folderOf,
  isUnder,
  primitiveFiles,
  PRIMITIVE_FILE,
} from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { escaped } from "../lib/text.ts";

function pascalCase(name: string) {
  return name
    .split(/[-_.]/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join("");
}

const ROW = String.raw`^\s*(?:[-*]\s+|\d+[.)]\s+|\|\s*|#{1,6}\s+)`;

const BULLET = String.raw`^\s*(?:[-*]|\d+[.)])\s+`;

const CLOSE = String.raw`\]?(?:\([^)]*\))?(?:\*\*|__)?\s*`;

function label(name: string) {
  return `(?:\\*\\*|__)?\\[?${escaped(name)}`;
}

function lists(text: string, name: string) {
  return new RegExp(
    `${ROW}${label(name)}(?:[^\\w-]|$)|\`(?:[\\w@.-]+/)*${escaped(name)}(?:\\.(?:[jt]sx?|svelte|vue|astro))?\``,
    "im",
  ).test(text);
}

const INDEX_ENTRY = /^\s*[-*]\s+[\w<*][^:`]*:\s.*`([\w@./-]+)`\s*$/;

const FILE_ENTRY = /\/|\.(?:[jt]sx?|svelte|vue|astro)$/;

function isEntry(line: string, name: string) {
  return new RegExp(`${ROW}${label(name)}${CLOSE}(?::|\\||$)`, "i").test(line);
}

function isBare(line: string, name: string) {
  const [, between = "", path = ""] =
    new RegExp(
      `${BULLET}${label(name)}${CLOSE}:(.*)\`([^\`]+)\`\\s*$`,
      "i",
    ).exec(line) ?? [];
  return (
    FILE_ENTRY.test(path) &&
    !between.includes("`") &&
    /^[\s\p{P}\p{S}]*$/u.test(between)
  );
}

const BLOCK = /^\s*(?:[-*+]\s|\d+[.)]\s|#|\|)/;

function indentOf(line: string) {
  return line.length - line.trimStart().length;
}

function continues(lines: string[], index: number) {
  const rest = lines.slice(index + 1);
  const gap = rest.findIndex((line) => line.trim() !== "");
  const next = rest[gap] ?? "";
  return (
    gap !== -1 &&
    (indentOf(next) > indentOf(lines[index] ?? "") ||
      (gap === 0 && !BLOCK.test(next)))
  );
}

function isUndescribed(text: string, names: string[]) {
  const lines = text.split("\n");
  const entries = lines.flatMap((line, index) =>
    names.some((name) => isEntry(line, name)) ? [index] : [],
  );
  return (
    entries.length > 0 &&
    entries.every(
      (index) =>
        names.some((name) => isBare(lines[index] ?? "", name)) &&
        !continues(lines, index),
    )
  );
}

export const indexInSync = ratcheted(
  {
    descriptions: boolean(true),
    ignore: list([
      "\\.(?:test|spec|stories)\\.",
      "(?:^|/)(?:__tests__|__mocks__|__fixtures__|tests?|fixtures)/",
      "(?:^|/)index\\.[jt]sx?$",
    ]),
    index: string(),
    primitives: folders("design-system/components"),
  },
  ({
    file,
    options: { descriptions, ignore, index: given, primitives },
    project: { alias, root: cwd, source },
    report,
  }): Visitor => {
    if (!isUnder(file, primitives)) {
      return {};
    }
    const fallback = source("design-system/INDEX.md");
    const candidates = [
      fallback,
      ...primitives.map((folder) => `${folder}/INDEX.md`),
    ];
    const index =
      given ??
      candidates.find((path) => existsSync(join(cwd, path))) ??
      candidates.find((path) => existsSync(join(cwd, posix.dirname(path)))) ??
      fallback;
    const ignored = ignore.map((pattern) => new RegExp(pattern));
    const isListed = (path: string) =>
      !ignored.some((pattern) => pattern.test(path));
    return {
      Program(program: Node) {
        if (!isListed(file)) {
          return;
        }
        const files = primitiveFiles(cwd, primitives).filter(isListed);
        const isFirst = files[0] === file;
        const path = join(cwd, index);
        const found = statSync(path, { throwIfNoEntry: false });
        const text = found?.isFile() ? readFresh(path) : null;
        if (text === null) {
          if (isFirst) {
            report({
              message: found
                ? `${index} is a folder. Set index to the file in it that lists every component.`
                : `${index} does not exist. Create it with one line per component${given === undefined ? ", or set index to the file that lists them" : ""}.`,
              node: program,
            });
          }
          return;
        }
        const stem = file.replace(PRIMITIVE_FILE, "");
        const base = posix.basename(stem);
        const spellings = [base, pascalCase(base)];
        if (!spellings.some((name) => lists(text, name))) {
          report({
            message: `${base} has no line in ${index}. Add a line that names it and says what it is for.`,
            node: program,
          });
        } else if (descriptions && isUndescribed(text, spellings)) {
          report({
            message: `${base} has no description in ${index}. Write what it is for between the colon and the path.`,
            node: program,
          });
        }
        if (!isFirst) {
          return;
        }
        const names = new Set(
          files.map((candidate) =>
            posix.basename(candidate.replace(PRIMITIVE_FILE, "")),
          ),
        );
        const exists = (entry: string) =>
          [
            folderOf(entry, alias),
            posix.join(posix.dirname(index), entry),
          ].some((candidate) =>
            [
              "",
              ".ts",
              ".tsx",
              ".js",
              ".jsx",
              ".svelte",
              ".vue",
              ".astro",
            ].some(
              (extension) =>
                statSync(join(cwd, `${candidate}${extension}`), {
                  throwIfNoEntry: false,
                }) !== undefined,
            ),
          );
        for (const line of text.split("\n")) {
          const entry = INDEX_ENTRY.exec(line)?.[1];
          if (
            entry &&
            FILE_ENTRY.test(entry) &&
            !exists(entry) &&
            !names.has(posix.basename(entry).replace(PRIMITIVE_FILE, ""))
          ) {
            report({
              message: `${index} lists ${entry} and no component file matches it. Remove the line or fix the path.`,
              node: program,
            });
          }
        }
      },
    };
  },
);
