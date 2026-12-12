import { existsSync } from "node:fs";
import { join } from "node:path";

import { bringsComponent, importSites, resolveImport } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const oneWayImports = ratcheted(
  { layers: list() },
  ({
    file,
    isTest,
    options: { layers: given },
    project: { alias, localFolder, primitives, root, source },
    report,
  }) => {
    const layers = given?.map((layer) => [localFolder(layer)]) ?? [
      primitives ?? [source("design-system")],
      [source("components")],
      [source("app")],
    ];

    const layerOf = (path: string) => {
      for (const [level, folders] of layers.entries()) {
        const folder = folders.find((layer) => isUnder(path, [layer]));
        if (folder) {
          return { folder, level };
        }
      }
      return null;
    };
    const from = isTest ? null : layerOf(file);
    return importSites((imported, node) => {
      const target = resolveImport(file, imported, alias);
      const to = target ? layerOf(target) : null;
      if (
        from &&
        to &&
        to.level > from.level &&
        existsSync(join(root, to.folder))
      ) {
        const fix = bringsComponent(node)
          ? `Pass what this needs through props, or move the file up to ${to.folder}.`
          : `Move ${imported} out of ${to.folder}, or pass what this needs through props.`;
        report({
          message: `${from.folder} sits below ${to.folder} and can't import from it. ${fix}`,
          node: node.source ?? node,
        });
      }
    });
  },
);
