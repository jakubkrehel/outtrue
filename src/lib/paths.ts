import { existsSync, readdirSync, readFileSync } from "node:fs";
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

const WORKSPACE_FILES = [
  "pnpm-workspace.yaml",
  "lerna.json",
  "nx.json",
  "rush.json",
];

const standalone = new Map<string, boolean>();

// A workspace root has no source folder of its own, so only a package that is known to stand alone is expected to hold one.
function standsAlone(cwd: string) {
  const known = standalone.get(cwd);
  if (known !== undefined) {
    return known;
  }
  let alone = false;
  try {
    const manifest: unknown = JSON.parse(
      readFileSync(join(cwd, "package.json"), "utf8"),
    );
    alone =
      typeof manifest === "object" &&
      manifest !== null &&
      !("workspaces" in manifest) &&
      !WORKSPACE_FILES.some((name) => existsSync(join(cwd, name)));
  } catch {
    alone = false;
  }
  standalone.set(cwd, alone);
  return alone;
}

function aliasTo(folder: string, alias: Alias) {
  return Object.entries(alias).find(
    ([, target]) => target !== "" && folder.startsWith(target),
  );
}

export function missingAlias(cwd: string, folder: string, alias: Alias) {
  const found = aliasTo(folder, alias);
  return found && !existsSync(join(cwd, found[1])) ? found : undefined;
}

// A folder whose first part is missing may be a package name, so it is only reported when an alias put that part there.
export function missingFolder(cwd: string, folder: string, alias: Alias) {
  const [root = ""] = folder.split("/");
  if (existsSync(join(cwd, folder))) {
    return null;
  }
  return existsSync(join(cwd, root)) ||
    (standsAlone(cwd) && aliasTo(folder, alias))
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
