import { readFileSync, statSync } from "node:fs";

const files = new Map<string, { modified: number; text: string }>();

export function readFresh(path: string) {
  const stats = statSync(path, { throwIfNoEntry: false });
  if (!stats?.isFile()) {
    return null;
  }
  const modified = stats.mtimeMs;
  const known = files.get(path);
  if (known?.modified === modified) {
    return known.text;
  }
  const text = readFileSync(path, "utf8");
  files.set(path, { modified, text });
  return text;
}
