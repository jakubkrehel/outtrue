import { type ElementStyle, elementStyles } from "./css.ts";
import type { Project } from "./paths.ts";

const EVERY_ELEMENT = new Set(["*", ":root", "body", "html"]);

export function styledTags(
  project: Project,
  matches: (style: ElementStyle) => boolean,
) {
  let tags: Set<string> | undefined;
  return (tag: string) => {
    tags ??= new Set(
      elementStyles(project).flatMap((style) =>
        matches(style)
          ? style.elements.map((element) =>
              EVERY_ELEMENT.has(element) ? "*" : element,
            )
          : [],
      ),
    );
    return tags.has("*") || tags.has(tag);
  };
}
