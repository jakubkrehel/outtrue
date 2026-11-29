import { importVisitor, isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const oneWayImports = ratcheted<{
  layers?: string[];
  primitives?: string[];
}>(
  {
    alias: { additionalProperties: { type: "string" }, type: "object" },
    layers: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    { layers: given, primitives: configured },
    report,
    { alias, designSystem, folder: folderOf },
  ) => {
    const primitives = configured ?? [designSystem];
    const layers = given?.map((layer) => [folderOf(layer)]) ?? [
      primitives,
      ["src/components"],
      ["src/app"],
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
