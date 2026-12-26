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

import { readFresh } from "./files.ts";

export type Alias = Record<string, string>;

export const ALIAS: Alias = { "@/": "src/" };

export const HOME = "design-system";

export interface Project {
  alias: Alias;
  localFolder: (entry: string) => string;
  primitives: string[] | undefined;
  root: string;
  source: (folder: string) => string;
}

export function aliased(path: string, alias: Alias) {
  const prefix = Object.keys(alias).find((key) => path.startsWith(key));
  return prefix ? `${alias[prefix]}${path.slice(prefix.length)}` : null;
}

export function folderOf(entry: string, alias: Alias) {
  return (aliased(entry, alias) ?? entry)
    .replace(/^\.\//, "")
    .replace(/\/$/, "");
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

export const SOURCE_FILE = /\.[jt]sx?$/;
export const PRIMITIVE_FILE = /\.(?:[jt]sx?|svelte|vue|astro)$/;

function sourceFiles(cwd: string, folder: string): string[] {
  const root = join(cwd, folder);
  if (!existsSync(root)) {
    return [];
  }
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && PRIMITIVE_FILE.test(entry.name))
    .map((entry) => pathFrom(cwd, join(entry.parentPath, entry.name)))
    .toSorted();
}

// A test or fixtures folder under app/ or pages/ is a route segment, and it ships.
export const TEST_FILE =
  /\.(?:test|spec|stories)\.(?:[cm]?[jt]sx?|svelte|vue|astro)$|(?:^|\/)(?:__tests__|__mocks__|__fixtures__)\/|^(?:(?!(?:app|pages)\/)[^/]+\/)*(?:tests?|fixtures)\//;

export function componentKey(file: string) {
  return posix
    .basename(file)
    .replace(/\..+$/, "")
    .replaceAll(/[-_]/g, "")
    .toLowerCase();
}

export const SETTLED = 20;

function settled<Value>(read: (cwd: string, folders: string[]) => Value) {
  const known = new Map<string, { read: number; value: Value }>();
  return (cwd: string, folders: string[]) => {
    const key = [cwd, ...folders].join("\n");
    const last = known.get(key);
    if (last && performance.now() - last.read < SETTLED) {
      return last.value;
    }
    const value = read(cwd, folders);
    known.set(key, { read: performance.now(), value });
    return value;
  };
}

export const primitiveFiles = settled((cwd, folders) =>
  folders.flatMap((folder) => sourceFiles(cwd, folder)),
);

export const JSX_FILE = /\.[jt]sx$/;
const COMPONENT_FILE = /\.(?:[jt]sx|svelte|vue|astro)$/;

export function sameFramework(file: string, candidate: string) {
  const template = /\.(?:svelte|vue|astro)$/;
  return template.exec(file)?.[0] === template.exec(candidate)?.[0];
}

export const EXPORTS_COMPONENT =
  /\bexport\s+(?:default\s+(?:function\s+)?|(?:function|class|const)\s+|\{(?:[^}]*,)?\s*(?:\w+\s+as\s+)?)[A-Z][\dA-Z_]*[a-z]/;

export const ICON_FOLDER = /(?:^|\/)icons?\//;

function isPrimitive(cwd: string, folder: string, file: string) {
  return (
    !TEST_FILE.test(file) &&
    !ICON_FOLDER.test(posix.relative(folder, file)) &&
    componentKey(file) !== "index" &&
    (COMPONENT_FILE.test(file) ||
      EXPORTS_COMPONENT.test(readFresh(join(cwd, file)) ?? ""))
  );
}

// A folder can export Button from Root.svelte. Require the named export
// and its actual target before treating the folder as a primitive.
const REEXPORT =
  /^\s*export\s*\{\s*default\s+as\s+(\w+)\s*,?\s*\}\s*from\s*["'](\.\/[\w.-]+\.(?:svelte|vue|astro))["']/gm;

function barrelTargets(cwd: string, file: string, files: Set<string>) {
  if (!/\/index\.[jt]s$/.test(file)) return [];
  const folder = posix.dirname(file);
  const own = componentKey(folder);
  const text = readFresh(join(cwd, file)) ?? "";
  return [...text.matchAll(REEXPORT)].flatMap(([, name = "", target = ""]) => {
    const path = posix.join(folder, target);
    return name.toLowerCase() === own &&
      files.has(path) &&
      !TEST_FILE.test(path)
      ? [{ key: own, path }]
      : [];
  });
}

export const primitivesByName = settled((cwd, folders) => {
  const names = new Map<string, string[]>();
  const add = (key: string, path: string) => {
    const held = names.get(key) ?? [];
    if (!held.includes(path)) names.set(key, [...held, path]);
  };
  for (const folder of folders) {
    const files = new Set(sourceFiles(cwd, folder));
    for (const file of files) {
      if (isPrimitive(cwd, folder, file)) add(componentKey(file), file);
      if (ICON_FOLDER.test(posix.relative(folder, file))) continue;
      for (const { key, path } of barrelTargets(cwd, file, files))
        add(key, path);
    }
  }
  return names;
});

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
  return globs
    .map((glob) => glob.replace(/^\.\//, ""))
    .some((glob) =>
      /[*?{]/.test(glob)
        ? globPattern(glob).test(path)
        : isUnder(path, [glob.replace(/\/$/, "")]),
    );
}
