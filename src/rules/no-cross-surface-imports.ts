import { importVisitor, isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noCrossSurfaceImports = ratcheted<{
  composers?: string[];
  primitives?: string[];
  shared?: string[];
  surfaces?: string[];
}>(
  {
    alias: { additionalProperties: { type: "string" }, type: "object" },
    composers: { items: { type: "string" }, type: "array" },
    primitives: { type: "string" },
    shared: { items: { type: "string" }, type: "array" },
    surfaces: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    {
      composers = [],
      primitives: [primitives] = [],
      shared = [],
      surfaces = ["src/components"],
    },
    report,
    { alias, components, folder: folderOf },
  ) => {
    const home = primitives ?? components;
    const folders = surfaces.map(folderOf);
    const surfaceOf = (path: string) => {
      if (isUnder(path, [home])) {
        return null;
      }
      for (const folder of folders) {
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
