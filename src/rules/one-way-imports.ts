import { importVisitor } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const oneWayImports = ratcheted(
  { layers: list() },
  ({
    file,
    options: { layers: given },
    project: { alias, localFolder, primitives, source },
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
    const from = layerOf(file);
    return importVisitor(file, alias, (target, node) => {
      const to = layerOf(target);
      if (from && to && to.level > from.level) {
        report({
          message: `${from.folder} sits below ${to.folder} and can't import from it. Pass what this needs through props, or move the file up to ${to.folder}.`,
          node,
        });
      }
    });
  },
);
