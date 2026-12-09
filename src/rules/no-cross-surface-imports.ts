import { importVisitor } from "../lib/imports.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noCrossSurfaceImports = ratcheted(
  {
    composers: list([]),
    primitives: folders("design-system/components"),
    shared: list([]),
    surfaces: list(),
  },
  ({
    file,
    options: {
      composers,
      primitives: [home = ""],
      shared,
      surfaces,
    },
    project: { alias, localFolder, source },
    report,
  }) => {
    const surfaceFolders = surfaces?.map(localFolder) ?? [source("components")];
    const surfaceOf = (path: string) => {
      if (isUnder(path, [home])) {
        return null;
      }
      for (const folder of surfaceFolders) {
        if (path.startsWith(`${folder}/`)) {
          const [surface = "", ...rest] = path
            .slice(folder.length + 1)
            .split("/");
          return rest.length > 0 ? surface : null;
        }
      }
      return null;
    };
    const from = surfaceOf(file);
    return importVisitor(file, alias, (target, node) => {
      const to = surfaceOf(target);
      if (
        from &&
        to &&
        to !== from &&
        !shared.includes(to) &&
        !composers.includes(from)
      ) {
        report({
          message: `${from} imports from ${to}. A component two parts of the product use belongs to the design system. Move it to ${home}, or pass it in through props.`,
          node,
        });
      }
    });
  },
);
