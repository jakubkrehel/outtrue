import { dirname, join } from "node:path";

import { readFresh } from "./files.ts";
import { type Project } from "./paths.ts";

const RELATIVE_IMPORT = /@import\s+(?:url\()?["'](\.[^"']+\.css)["']/g;

function stylesheets(paths: string[], read = new Map<string, string>()) {
  for (const path of paths) {
    const css = read.has(path) ? null : readFresh(path);
    if (css === null) {
      continue;
    }
    read.set(path, css);
    stylesheets(
      [...css.matchAll(RELATIVE_IMPORT)].map(([, source = ""]) =>
        join(dirname(path), source),
      ),
      read,
    );
  }
  return read;
}

export function themed<Setting extends boolean | number, Value>(
  derive: (sheets: string[], setting: Setting) => Value,
) {
  const derived = new Map<string, { sheets: string[]; value: Value }>();
  return (
    { root, source }: Project,
    files: string[] | undefined,
    setting: Setting,
  ) => {
    const paths = (files ?? [source("app/globals.css")]).map((file) =>
      join(root, file),
    );
    const sheets = [...stylesheets(paths).values()];
    const key = [setting, ...paths].join("\n");
    const known = derived.get(key);
    if (
      known?.sheets.length === sheets.length &&
      known.sheets.every((css, index) => css === sheets[index])
    ) {
      return known.value;
    }
    const value = derive(sheets, setting);
    derived.set(key, { sheets, value });
    return value;
  };
}
