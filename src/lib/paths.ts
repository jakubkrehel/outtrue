import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, posix, relative, sep } from "node:path";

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

export function isAtOrUnder(path: string, folder: string) {
  return path === folder || path.startsWith(`${folder}/`);
}

export function isUnder(file: string, folders: string[]) {
  return folders.some((folder) => file.startsWith(`${folder}/`));
}

export function pathFrom(folder: string, filename: string) {
  return relative(folder, filename).split(sep).join("/");
}

const roots = new Map<string, string>();

export function packageRoot(cwd: string, filename: string) {
  const start = dirname(filename);
  const inside = relative(cwd, start);

  if (inside.startsWith("..") || isAbsolute(inside)) {
    return cwd;
  }

  const visited: string[] = [];
  let found = cwd;

  for (
    let folder = start;
    folder.length > cwd.length;
    folder = dirname(folder)
  ) {
    const known = roots.get(folder);

    if (known) {
      found = known;
      break;
    }

    visited.push(folder);

    if (existsSync(join(folder, "package.json"))) {
      found = folder;
      break;
    }
  }

  for (const folder of visited) {
    roots.set(folder, found);
  }

  return found;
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

const primitiveFiles = new Map<string, Map<string, string>>();

export function primitivesByName(cwd: string, folders: string[]) {
  const key = [
    cwd,
    ...folders.map((folder) => {
      const path = join(cwd, folder);
      return `${folder}:${existsSync(path) ? statSync(path).mtimeMs : 0}`;
    }),
  ].join("\n");
  let names = primitiveFiles.get(key);
  if (!names) {
    names = new Map(
      folders
        .flatMap((folder) => sourceFiles(cwd, folder))
        .filter((file) => !TEST_FILE.test(file))
        .map((file) => [componentKey(file), file]),
    );
    names.delete("index");
    primitiveFiles.set(key, names);
  }
  return names;
}
