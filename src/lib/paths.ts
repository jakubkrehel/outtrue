import { existsSync, readdirSync, statSync } from "node:fs";
import {
  dirname,
  isAbsolute,
  join,
  posix,
  relative,
  resolve,
  sep,
} from "node:path";

import { nameOf, type Node } from "./ast.ts";
import { type Visitor } from "./ratchet.ts";

export type Alias = Record<string, string>;

export const ALIAS: Alias = { "@/": "src/" };

function aliased(path: string, alias: Alias) {
  const prefix = Object.keys(alias).find((key) => path.startsWith(key));
  return prefix ? `${alias[prefix]}${path.slice(prefix.length)}` : null;
}

export function resolveImport(file: string, source: string, alias: Alias) {
  return source.startsWith(".")
    ? posix.join(posix.dirname(file), source)
    : aliased(source, alias);
}

export function folderOf(entry: string, alias: Alias) {
  return (aliased(entry, alias) ?? entry).replace(/\/$/, "");
}

export function designSystem(alias: Alias) {
  return aliased("@/design-system", alias) ?? "src/design-system";
}

// A package.json only marks a package when one of these sits beside it.
export function anchorsOf(folders: string[]) {
  return [...new Set(folders.map((folder) => folder.split("/", 1)[0] ?? ""))];
}

export function isUnder(path: string, folders: string[]) {
  return folders.some(
    (folder) => path === folder || path.startsWith(`${folder}/`),
  );
}

export function importedFrom(folders: string[], file: string, alias: Alias) {
  const sources = new Map<string, string>();
  const matches = (source: string) => {
    const target = resolveImport(file, source, alias);
    return (
      isUnder(source, folders) || (target !== null && isUnder(target, folders))
    );
  };
  return {
    collect(node: Node) {
      const source = node.source?.value;
      if (typeof source !== "string" || !matches(source)) {
        return;
      }
      for (const specifier of node.specifiers ?? []) {
        const local = nameOf(specifier.local);
        if (local) {
          sources.set(local, source);
        }
      }
    },
    sources,
  };
}

export function importVisitor(
  file: string,
  alias: Alias,
  check: (target: string, node: Node) => void,
): Visitor {
  const visit = (node: Node) => {
    const source = node.source?.value;
    const target =
      typeof source === "string" ? resolveImport(file, source, alias) : null;
    if (target) {
      check(target, node.source ?? node);
    }
  };
  return {
    ExportAllDeclaration: visit,
    ExportNamedDeclaration: visit,
    ImportDeclaration: visit,
    ImportExpression: visit,
  };
}

export function pathFrom(folder: string, filename: string) {
  return relative(folder, filename).split(sep).join("/");
}

// A package.json rarely appears mid-session, so unlike the primitives listing this is never re-read.
const roots = new Map<string, string>();

function nearestPackage(
  top: string,
  folder: string,
  anchors: string[],
): string {
  const parent = dirname(folder);
  if (folder === top || parent === folder) {
    return top;
  }
  const key = [top, folder, ...anchors].join("\n");
  const known = roots.get(key);
  if (known) {
    return known;
  }
  const root =
    existsSync(join(folder, "package.json")) &&
    anchors.some((anchor) => existsSync(join(folder, anchor)))
      ? folder
      : nearestPackage(top, parent, anchors);
  roots.set(key, root);
  return root;
}

export function packageRoot(cwd: string, filename: string, anchors: string[]) {
  const top = resolve(cwd);
  const folder = resolve(dirname(filename));
  const inside = relative(top, folder);

  return inside.startsWith("..") || isAbsolute(inside)
    ? top
    : nearestPackage(top, folder, anchors);
}

export const SOURCE_FILE = /\.(?:tsx?|jsx?)$/;

export function sourceFiles(cwd: string, folder: string): string[] {
  const root = join(cwd, folder);
  if (!existsSync(root)) {
    return [];
  }
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE_FILE.test(entry.name))
    .map((entry) => pathFrom(cwd, join(entry.parentPath, entry.name)))
    .toSorted();
}

export function missingFolder(cwd: string, folder: string) {
  const [root = ""] = folder.split("/");
  return existsSync(join(cwd, root)) && !existsSync(join(cwd, folder))
    ? folder
    : null;
}

const TEST_FILE = /\.(?:test|spec|stories)\.[jt]sx?$/;

export function componentKey(file: string) {
  return posix
    .basename(file)
    .replace(/\..+$/, "")
    .replaceAll(/[-_]/g, "")
    .toLowerCase();
}

function foldersUnder(root: string) {
  return existsSync(root)
    ? [
        root,
        ...readdirSync(root, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => join(entry.parentPath, entry.name)),
      ]
    : [root];
}

// A file added or removed changes the mtime of the folder that holds it.
function mtimesOf(folders: string[]) {
  return folders.map(
    (folder) => statSync(folder, { throwIfNoEntry: false })?.mtimeMs ?? 0,
  );
}

// A run lints thousands of files in a row, so the folders are only looked at again after this many milliseconds.
export const SETTLED = 20;

// The file system stamps times in coarse ticks, so a folder changed this recently may change again under the same mtime.
const RACY = 1000;

const primitiveFiles = new Map<
  string,
  {
    names: Map<string, string>;
    racy: boolean;
    read: number;
    stamp: string;
    watched: string[];
  }
>();

export function primitivesByName(cwd: string, folders: string[]) {
  const key = [cwd, ...folders].join("\n");
  const known = primitiveFiles.get(key);
  const now = performance.now();
  if (known && now - known.read < SETTLED) {
    return known.names;
  }
  if (known && !known.racy && known.stamp === mtimesOf(known.watched).join()) {
    known.read = now;
    return known.names;
  }
  const watched = folders.flatMap((folder) => foldersUnder(join(cwd, folder)));
  const mtimes = mtimesOf(watched);
  const names = new Map(
    folders
      .flatMap((folder) => sourceFiles(cwd, folder))
      .filter((file) => !TEST_FILE.test(file))
      .map((file) => [componentKey(file), file]),
  );
  names.delete("index");
  primitiveFiles.set(key, {
    names,
    racy: Math.max(...mtimes) > Date.now() - RACY,
    read: now,
    stamp: mtimes.join(),
    watched,
  });
  return names;
}
