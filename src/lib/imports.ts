import { posix } from "node:path";

import { nameOf, type Node, type Visitor } from "./ast.ts";
import { type Alias, aliased, isUnder } from "./paths.ts";

export function sourceOf(node: Node) {
  const source = node.source?.value;
  return typeof source === "string" ? source : null;
}

export function resolveImport(file: string, source: string, alias: Alias) {
  return source.startsWith(".")
    ? posix.join(posix.dirname(file), source)
    : aliased(source, alias);
}

export function isDefault(specifier: Node) {
  return specifier.type === "ImportDefaultSpecifier";
}

export function localsOf(
  node: Node,
  picked: (specifier: Node) => boolean = () => true,
) {
  return (node.specifiers ?? [])
    .filter(picked)
    .flatMap((specifier) => nameOf(specifier.local) ?? []);
}

export function importedFrom(folders: string[], file: string, alias: Alias) {
  const sources = new Map<string, string>();
  return {
    collect(node: Node) {
      const source = sourceOf(node);
      const target =
        source === null ? null : resolveImport(file, source, alias);
      if (
        source === null ||
        !(
          isUnder(source, folders) ||
          (target !== null && isUnder(target, folders))
        )
      ) {
        return;
      }
      for (const local of localsOf(node)) {
        sources.set(local, source);
      }
    },
    sources,
  };
}

export function importSites(
  visit: (source: string, node: Node) => void,
): Visitor {
  const each = (node: Node) => {
    const source = sourceOf(node);
    if (source !== null) {
      visit(source, node);
    }
  };
  return {
    ExportAllDeclaration: each,
    ExportNamedDeclaration: each,
    ImportDeclaration: each,
    ImportExpression: each,
  };
}

export function importVisitor(
  file: string,
  alias: Alias,
  check: (target: string, node: Node) => void,
) {
  return importSites((source, node) => {
    const target = resolveImport(file, source, alias);
    if (target) {
      check(target, node.source ?? node);
    }
  });
}

export function isTypeOnly(node: Node) {
  const specifiers = node.specifiers ?? [];
  return (
    node.importKind === "type" ||
    node.exportKind === "type" ||
    (specifiers.length > 0 &&
      specifiers.every(
        (specifier) =>
          specifier.importKind === "type" || specifier.exportKind === "type",
      ))
  );
}

export function isFrom(source: string, packages: string[]) {
  return packages.some(
    (name) =>
      source === name ||
      source.startsWith(name.endsWith("/") ? name : `${name}/`),
  );
}
