import { statSync } from "node:fs";
import { join } from "node:path";
import { bringsComponent, importSites, resolveImport } from "../lib/imports.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { primitivesMissing } from "../lib/primitives-warning.ts";
import { ratcheted } from "../lib/ratchet.ts";

const EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".mjs",
  ".cts",
  ".cjs",
];

function isFile(name: string) {
  return statSync(name, { throwIfNoEntry: false })?.isFile();
}

function hasIndex(path: string) {
  return (
    EXTENSIONS.some((ext) => isFile(join(path, "index" + ext))) &&
    !EXTENSIONS.some((ext) => isFile(path + ext)) &&
    !isFile(join(path, "package.json"))
  );
}

export const noCrossSurfaceImports = ratcheted(
  {
    composers: list([]),
    primitives: folders("design-system/components"),
    shared: list(["common", "shared"]),
    surfaces: list(),
  },
  ({
    file,
    isTest,
    options: { composers, primitives, shared, surfaces },
    project: { alias, localFolder, root, source },
    report,
  }) => {
    if (primitivesMissing(root, primitives, alias)) {
      return {};
    }
    const [home = ""] = primitives;
    const surfaceFolders = surfaces?.map(localFolder) ?? [source("components")];
    const surfaceOf = (path: string) => {
      if (isUnder(path, primitives)) {
        return null;
      }
      for (const folder of surfaceFolders) {
        if (path.startsWith(`${folder}/`)) {
          const [surface = "", ...rest] = path
            .slice(folder.length + 1)
            .split("/");
          return rest.length > 0 || hasIndex(join(root, path)) ? surface : null;
        }
      }
      return null;
    };
    const from = isTest ? null : surfaceOf(file);
    return importSites((imported, node) => {
      const target = resolveImport(file, imported, alias);
      const to = target ? surfaceOf(target) : null;
      if (
        from &&
        to &&
        to !== from &&
        !shared.includes(to) &&
        !composers.includes(from) &&
        bringsComponent(node)
      ) {
        report({
          message: `${from} imports from ${to}. A component two parts of the product use belongs to the design system. Move it to ${home}, or pass it in through props.`,
          node: node.source ?? node,
        });
      }
    });
  },
);
