import { existsSync, readdirSync } from "node:fs";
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

export function sourceFolder(folder: string, alias: Alias) {
  return aliased(`@/${folder}`, alias) ?? `src/${folder}`;
}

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

export interface Missing {
  folder: string;
  through?: { prefix: string; target: string };
}

export function missingFolder(
  cwd: string,
  folder: string,
  alias: Alias,
): Missing | null {
  if (existsSync(join(cwd, folder))) {
    return null;
  }
  const [root = ""] = folder.split("/");
  if (existsSync(join(cwd, root))) {
    return { folder };
  }
  const [prefix, target] =
    Object.entries(alias).find(
      ([, held]) => held !== "" && folder.startsWith(held),
    ) ?? [];
  return prefix !== undefined && target !== undefined
    ? { folder, through: { prefix, target } }
    : null;
}

export function unreadAlias(cwd: string, alias: Alias) {
  const [prefix, target] =
    Object.entries(alias).find(
      ([, held]) => held !== "" && !existsSync(join(cwd, held)),
    ) ?? [];
  return prefix !== undefined && target !== undefined
    ? { prefix, target }
    : null;
}

export function importsThrough(program: Node, prefix: string) {
  return (program.body ?? []).some((statement) => {
    const source = statement.source?.value;
    return typeof source === "string" && source.startsWith(prefix);
  });
}

const TEST_FILE = /\.(?:test|spec|stories)\.[jt]sx?$/;

export function componentKey(file: string) {
  return posix
    .basename(file)
    .replace(/\..+$/, "")
    .replaceAll(/[-_]/g, "")
    .toLowerCase();
}

export const SETTLED = 20;

const primitiveFiles = new Map<
  string,
  { names: Map<string, string>; read: number }
>();

export function primitivesByName(cwd: string, folders: string[]) {
  const key = [cwd, ...folders].join("\n");
  const known = primitiveFiles.get(key);
  if (known && performance.now() - known.read < SETTLED) {
    return known.names;
  }
  const names = new Map(
    folders
      .flatMap((folder) => sourceFiles(cwd, folder))
      .filter((file) => !TEST_FILE.test(file))
      .map((file) => [componentKey(file), file]),
  );
  names.delete("index");
  primitiveFiles.set(key, { names, read: performance.now() });
  return names;
}

function globPattern(glob: string) {
  let pattern = "";
  let depth = 0;
  for (let index = 0; index < glob.length; index++) {
    const character = glob[index] ?? "";
    if (character === "*" && glob[index + 1] === "*") {
      index++;
      if (glob[index + 1] === "/") {
        index++;
        pattern += "(?:.*/)?";
      } else {
        pattern += ".*";
      }
    } else if (character === "*") {
      pattern += "[^/]*";
    } else if (character === "?") {
      pattern += "[^/]";
    } else if (character === "{") {
      depth++;
      pattern += "(?:";
    } else if (character === "}" && depth > 0) {
      depth--;
      pattern += ")";
    } else if (character === "," && depth > 0) {
      pattern += "|";
    } else {
      pattern += character.replace(/[$()+.[\\\]^|]/, "\\$&");
    }
  }
  return new RegExp(`^${pattern}$`);
}

export function matchesAny(path: string, globs: string[]) {
  return globs.some((glob) =>
    /[*?{]/.test(glob)
      ? globPattern(glob).test(path)
      : isUnder(path, [glob.replace(/\/$/, "")]),
  );
}

export function isTypeOnly(node: Node) {
  const specifiers = node.specifiers ?? [];
  return (
    node.importKind === "type" ||
    node.exportKind === "type" ||
    (specifiers.length > 0 &&
      specifiers.every(
        (specifier) =>
          specifier.importKind === "type" || specifier.exportKind === "type",
      ))
  );
}

export function isFrom(source: string, packages: string[]) {
  return packages.some(
    (name) =>
      source === name ||
      source.startsWith(name.endsWith("/") ? name : `${name}/`),
  );
}
