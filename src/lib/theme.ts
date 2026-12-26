import { readdirSync, statSync } from "node:fs";
import { dirname, join, sep } from "node:path";

import { readFresh } from "./files.ts";
import { aliased, pathFrom, type Project } from "./paths.ts";

const COMMENT = /\/\*[\s\S]*?\*\//g;

const IMPORT = /@import\s+(?:url\(\s*)?(["'])([^"']+)\1(?![^;]*\breference\b)/g;

const ENTRY =
  /@import\s+(?:url\(\s*)?["']tailwindcss(?:\/[^"']*)?["'](?![^;]*\breference\b)|@tailwind\s+(?:base|components|utilities)\b/;

const CORE = /^tailwindcss(?:\/|$)/;

const REMOTE = /^(?:[a-z][\w+.-]*:|\/\/)/i;

const STYLESHEET = /\.(?:css|less|sass|scss)$/;

const SKIPPED =
  /^(?:\..*|node_modules|dist|build|out|coverage|storybook-static|__fixtures__|__mocks__|__tests__|fixtures|tests?)$/;

const FOLDERS = 10_000;

const CONDITIONS = ["style", "default", "import", "require"];

export function uncommented(css: string) {
  return css.replaceAll(COMMENT, "");
}

function isFile(path: string) {
  return statSync(path, { throwIfNoEntry: false })?.isFile() === true;
}

function existing(path: string) {
  return [path, `${path}.css`].find(isFile) ?? null;
}

type Exports = Record<string, unknown> | string | unknown[] | null | undefined;

function conditioned(target: unknown): string | null {
  if (typeof target === "string") {
    return target;
  }
  if (Array.isArray(target)) {
    return target.map(conditioned).find((found) => found !== null) ?? null;
  }
  if (typeof target !== "object" || target === null) {
    return null;
  }
  const conditions = target as Record<string, unknown>;
  for (const condition of CONDITIONS) {
    const found = conditioned(conditions[condition]);
    if (found?.endsWith(".css")) {
      return found;
    }
  }
  return null;
}

function exported(exports: Exports, key: string) {
  if (
    typeof exports !== "object" ||
    exports === null ||
    Array.isArray(exports)
  ) {
    return key === "." ? conditioned(exports) : null;
  }
  const keys = Object.keys(exports);
  if (!keys.some((entry) => entry.startsWith("."))) {
    return key === "." ? conditioned(exports) : null;
  }
  if (Object.hasOwn(exports, key)) {
    return conditioned(exports[key]);
  }
  for (const pattern of keys) {
    const [before = "", after, extra] = pattern.split("*");
    if (
      after !== undefined &&
      extra === undefined &&
      key.startsWith(before) &&
      key.endsWith(after) &&
      key.length >= before.length + after.length
    ) {
      const target = conditioned(exports[pattern]);
      return (
        target?.replace(
          "*",
          key.slice(before.length, key.length - after.length),
        ) ?? null
      );
    }
  }
  return null;
}

function packaged(home: string, subpath: string) {
  const text = readFresh(join(home, "package.json"));
  let manifest: { exports?: Exports; style?: unknown } = {};
  try {
    manifest = text === null ? {} : JSON.parse(text);
  } catch {
    return null;
  }
  const target =
    exported(manifest.exports, subpath ? `.${subpath}` : ".") ??
    (subpath ||
      (typeof manifest.style === "string" ? manifest.style : "index.css"));
  return existing(join(home, target));
}

const resolved = new Map<string, string | null>();

function packageStylesheet(folder: string, specifier: string) {
  const key = `${folder}\n${specifier}`;
  if (resolved.has(key)) {
    return resolved.get(key) ?? null;
  }
  const [, name = "", subpath = ""] =
    /^((?:@[^/]+\/)?[^/]+)(\/.*)?$/.exec(specifier) ?? [];
  const found = name ? installed(folder, name, subpath) : null;
  resolved.set(key, found);
  return found;
}

function installed(folder: string, name: string, subpath: string) {
  for (let current = folder; ; current = dirname(current)) {
    const home = join(current, "node_modules", name);
    if (isFile(join(home, "package.json"))) {
      return packaged(home, subpath);
    }
    if (dirname(current) === current) {
      return null;
    }
  }
}

function resolveImport(from: string, specifier: string, project: Project) {
  if (specifier.startsWith(".")) {
    return existing(join(dirname(from), specifier));
  }
  const local = aliased(specifier, project.alias);
  return local === null
    ? packageStylesheet(dirname(from), specifier)
    : existing(join(project.root, local));
}

interface Imported {
  file: string | null;
  specifier: string;
}

function importsOf(path: string, css: string, project: Project): Imported[] {
  return [...uncommented(css).matchAll(IMPORT)]
    .map(([, , specifier = ""]) => specifier)
    .filter((specifier) => !(CORE.test(specifier) || REMOTE.test(specifier)))
    .map((specifier) => ({
      file: resolveImport(path, specifier, project),
      specifier,
    }));
}

// Tailwind inlines an import where it is written, ahead of the importer's own rules, so the importer is listed after it and wins.
function stylesheets(paths: string[], project: Project) {
  const sheets = new Map<string, string>();
  const seen = new Set<string>();
  const unresolved: string[] = [];
  const read = (path: string) => {
    const css = seen.has(path) ? null : readFresh(path);
    seen.add(path);
    if (css === null) {
      return;
    }
    for (const { file, specifier } of importsOf(path, css, project)) {
      if (file === null) {
        unresolved.push(specifier);
      } else {
        read(file);
      }
    }
    sheets.set(path, css);
  };
  for (const path of paths) {
    read(path);
  }
  return { sheets: [...sheets.values()], unresolved };
}

const listed = new Map<
  string,
  { files: string[]; directories: Map<string, bigint> }
>();

function discover(root: string) {
  const known = listed.get(root);
  try {
    if (
      known &&
      [...known.directories].every(
        ([path, changed]) =>
          statSync(path, { bigint: true, throwIfNoEntry: false })?.ctimeNs ===
          changed,
      )
    ) {
      return known.files;
    }
    const files: string[] = [];
    const directories = new Map<string, bigint>();
    const folders = [root];
    while (folders.length > 0) {
      if (directories.size >= FOLDERS) return null;
      const folder = folders.pop() ?? root;
      directories.set(folder, statSync(folder, { bigint: true }).ctimeNs);
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory() && !SKIPPED.test(entry.name)) {
          folders.push(path);
        } else if (entry.isFile() && STYLESHEET.test(entry.name)) {
          files.push(path);
        }
      }
    }
    files.sort();
    listed.set(root, { files, directories });
    return files;
  } catch {
    // An unreadable directory can hide the entry that defines the spacing scale.
    return null;
  }
}

export function styleFiles(root: string) {
  return discover(root) ?? [];
}

export function projectSheets(project: Project) {
  return stylesheets(styleFiles(project.root), project).sheets;
}

const discovered = new Map<
  string,
  { entries: string[]; files: string[]; texts: (string | null)[] }
>();

function entriesOf(project: Project) {
  const files = discover(project.root);
  if (!files) return null;
  const texts = files.map(readFresh);
  const key = `${project.root}\n${JSON.stringify(project.alias)}`;
  const known = discovered.get(key);
  if (
    known?.files === files &&
    known.texts.length === texts.length &&
    known.texts.every((text, index) => text === texts[index])
  ) {
    return known.entries;
  }
  const imports = new Map<string, string[]>();
  const importsFrom = (path: string) => {
    const css = readFresh(path);
    const found =
      imports.get(path) ??
      (css === null
        ? []
        : importsOf(path, css, project).flatMap(({ file }) =>
            file === null ? [] : [file],
          ));
    imports.set(path, found);
    return found;
  };
  const reaches = (path: string, seen: Set<string>): boolean => {
    if (seen.has(path)) {
      return false;
    }
    seen.add(path);
    const css = readFresh(path);
    return (
      (css !== null && ENTRY.test(uncommented(css))) ||
      importsFrom(path).some((file) => reaches(file, seen))
    );
  };
  const imported = new Set(files.flatMap(importsFrom));
  const entries = files.filter(
    (file) => !imported.has(file) && reaches(file, new Set()),
  );
  discovered.set(key, { entries, files, texts });
  return entries;
}

function shared(entry: string, file: string) {
  const from = dirname(entry).split(sep);
  const to = dirname(file).split(sep);
  let depth = 0;
  while (depth < from.length && from[depth] === to[depth]) {
    depth++;
  }
  return depth;
}

function defaultSheets(project: Project, file: string | undefined) {
  const found = entriesOf(project);
  if (!found) return null;
  const linted = file === undefined ? undefined : join(project.root, file);
  const holding = found.filter(
    (entry) =>
      linted !== undefined &&
      `${dirname(linted)}${sep}`.startsWith(`${dirname(entry)}${sep}`),
  );
  const entries = holding.length > 0 ? holding : found;
  const deepest = Math.max(
    ...entries.map((entry) => (linted ? shared(entry, linted) : 0)),
  );
  const nearest = entries.filter(
    (entry) => (linted ? shared(entry, linted) : 0) === deepest,
  );
  return nearest.length === 1
    ? nearest
    : [join(project.root, project.source("app/globals.css"))];
}

function sheetPaths(
  project: Project,
  files: string[] | undefined,
  file: string | undefined,
) {
  return files === undefined
    ? defaultSheets(project, file)
    : files.map((written) => join(project.root, written));
}

export function themeFiles(
  project: Project,
  files: string[] | undefined,
  file: string,
) {
  return (sheetPaths(project, files, file) ?? []).map((path) =>
    pathFrom(project.root, path),
  );
}

export function themed<Setting extends boolean | number, Value>(
  derive: (sheets: string[], setting: Setting, unresolved: string[]) => Value,
) {
  const derived = new Map<
    string,
    { sheets: string[]; unresolved: string; value: Value }
  >();
  return (
    project: Project,
    files: string[] | undefined,
    setting: Setting,
    file?: string,
  ) => {
    const paths = sheetPaths(project, files, file);
    if (!paths) return derive([], setting, [project.root]);
    const { sheets, unresolved } = stylesheets(paths, project);
    const key = [setting, ...paths].join("\n");
    const known = derived.get(key);
    if (
      known?.sheets.length === sheets.length &&
      known.sheets.every((css, index) => css === sheets[index]) &&
      known.unresolved === unresolved.join("\n")
    ) {
      return known.value;
    }
    const value = derive(sheets, setting, unresolved);
    derived.set(key, { sheets, unresolved: unresolved.join("\n"), value });
    return value;
  };
}
