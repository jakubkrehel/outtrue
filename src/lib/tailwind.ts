import { dirname, join } from "node:path";

import { readFresh } from "./files.ts";

interface Manifest {
  dependencies?: Record<string, unknown> | null;
  devDependencies?: Record<string, unknown> | null;
  peerDependencies?: Record<string, unknown> | null;
  version?: unknown;
}

function versionIn(
  path: string,
  versionOf: (manifest: Manifest) => unknown,
): [number, number] | undefined {
  try {
    const text = readFresh(path);
    const version = text === null ? null : versionOf(JSON.parse(text));
    const [, major, minor = "0"] =
      typeof version === "string"
        ? (/(\d+)(?:\.(\d+))?/.exec(version) ?? [])
        : [];
    return major === undefined ? undefined : [Number(major), Number(minor)];
  } catch {
    return undefined;
  }
}

export function packageVersion(file: string, name: string) {
  let folder = dirname(file);
  for (;;) {
    const version =
      versionIn(
        join(folder, "node_modules", name, "package.json"),
        ({ version: installed }) => installed,
      ) ??
      versionIn(join(folder, "package.json"), (manifest) =>
        [
          manifest.dependencies,
          manifest.devDependencies,
          manifest.peerDependencies,
        ]
          .map((held) => held?.[name])
          .find((range) => typeof range === "string"),
      );
    const parent = dirname(folder);
    if (version !== undefined || parent === folder) {
      return version;
    }
    folder = parent;
  }
}

export function tailwindVersion(file: string) {
  return packageVersion(file, "tailwindcss");
}

export type Version = ReturnType<typeof tailwindVersion>;

export function tailwindMajor(file: string) {
  return tailwindVersion(file)?.[0];
}
