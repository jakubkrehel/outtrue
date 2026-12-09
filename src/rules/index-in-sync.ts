import { statSync } from "node:fs";
import { join, posix } from "node:path";
import { type Node, type Visitor } from "../lib/ast.ts";
import { readFresh } from "../lib/files.ts";
import { folders, list, string } from "../lib/options.ts";
import {
  folderOf,
  isUnder,
  primitiveFiles,
  SOURCE_FILE,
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

function lists(text: string, name: string) {
  const written = escaped(name);
  return new RegExp(
    `^\\s*[-*]\\s+(?:\\*\\*|__)?${written}[^\\w-]|\`(?:[\\w@.-]+/)*${written}(?:\\.[jt]sx?)?\``,
    "im",
  ).test(text);
}

const INDEX_ENTRY = /^\s*[-*]\s+[\w<*][^:`]*:\s.*`([\w@./-]+)`\s*$/;

const FILE_ENTRY = /\/|\.[jt]sx?$/;

export const indexInSync = ratcheted(
  {
    ignore: list(["\\.(?:test|spec|stories)\\.", "(?:^|/)index\\.[jt]sx?$"]),
    index: string(),
    primitives: folders("design-system/components"),
  },
  ({
    file,
    options: { ignore, index: given, primitives },
    project: { alias, root: cwd, source },
    report,
  }): Visitor => {
    const index = given ?? source("design-system/INDEX.md");
    if (!isUnder(file, primitives)) {
      return {};
    }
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
        const text = readFresh(join(cwd, index));
        if (text === null) {
          if (isFirst) {
            report({
              message: `${index} does not exist. Create it with one line per component.`,
              node: program,
            });
          }
          return;
        }
        const stem = file.replace(SOURCE_FILE, "");
        const base = posix.basename(stem);
        if (!(lists(text, base) || lists(text, pascalCase(base)))) {
          report({
            message: `${base} has no line in ${index}. Add a line that names it and says what it is for.`,
            node: program,
          });
        }
        if (!isFirst) {
          return;
        }
        const names = new Set(
          files.map((candidate) =>
            posix.basename(candidate.replace(SOURCE_FILE, "")),
          ),
        );
        const isFolder = (entry: string) =>
          statSync(join(cwd, folderOf(entry, alias)), {
            throwIfNoEntry: false,
          })?.isDirectory() === true;
        for (const line of text.split("\n")) {
          const entry = INDEX_ENTRY.exec(line)?.[1];
          if (
            entry &&
            FILE_ENTRY.test(entry) &&
            !isFolder(entry) &&
            !names.has(posix.basename(entry).replace(SOURCE_FILE, ""))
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
