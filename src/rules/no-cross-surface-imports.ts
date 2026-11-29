import { COMPONENTS, folderOf, importVisitor, isUnder } from "../lib/paths.ts";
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
      primitives: [primitives = COMPONENTS] = [],
      shared = [],
      surfaces = ["src/components"],
    },
    report,
    { alias },
  ) => {
    const surfaceOf = (path: string) => {
      if (isUnder(path, [primitives])) {
        return null;
      }
      for (const entry of surfaces) {
        const folder = folderOf(entry, alias);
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
          message: `${from} imports from ${to}. A component two parts of the product use belongs to the design system. Move it to ${primitives}, or pass it in through props.`,
          node,
        });
      }
    });
  },
);
