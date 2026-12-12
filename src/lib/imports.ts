import { existsSync } from "node:fs";
import { join, posix } from "node:path";

import { nameOf, type Node, type Visitor } from "./ast.ts";
import { type Alias, aliased, isUnder } from "./paths.ts";

export function sourceOf(node: Node) {
  const source = node.source?.value;
  return typeof source === "string" ? source : null;
}

function isMissing(source: string, alias: Alias, root: string) {
  const prefix = Object.keys(alias).find((key) => source.startsWith(key));
  const folder = prefix === undefined ? "" : (alias[prefix] ?? "");
  return folder !== "" && !existsSync(join(root, folder));
}

export function resolveImport(
  file: string,
  source: string,
  alias: Alias,
  root?: string,
) {
  if (source.startsWith(".")) {
    return posix.join(posix.dirname(file), source);
  }
  return root !== undefined && isMissing(source, alias, root)
    ? null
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

export function importedFrom(
  folders: string[],
  file: string,
  alias: Alias,
  root?: string,
) {
  const sources = new Map<string, string>();
  return {
    collect(node: Node) {
      const source = sourceOf(node);
      const target =
        source === null ? null : resolveImport(file, source, alias, root);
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
  root?: string,
) {
  return importSites((source, node) => {
    const target = resolveImport(file, source, alias, root);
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

export const STATIC_RENDERERS = [
  "next/og",
  "@vercel/og",
  "satori",
  "react-email",
  "@react-email/",
  "@react-pdf/renderer",
];

export function isFrom(source: string, packages: string[]) {
  return packages.some(
    (name) =>
      source === name ||
      source.startsWith(name.endsWith("/") ? name : `${name}/`),
  );
}

export function rendersImage(program: Node) {
  return (program.body ?? []).some(
    (statement) =>
      statement.type === "ImportDeclaration" &&
      (sourceOf(statement) === "satori" ||
        (statement.specifiers ?? []).some(
          (specifier) => nameOf(specifier.imported) === "ImageResponse",
        )),
  );
}

export const COMPONENT_NAME = /^[A-Z](?![\dA-Z_]*$)/;

export function bringsComponent(node: Node) {
  if (isTypeOnly(node)) {
    return false;
  }
  if (
    node.type === "ImportExpression" ||
    node.type === "ExportAllDeclaration"
  ) {
    return true;
  }
  return (node.specifiers ?? []).some(
    (specifier) =>
      specifier.importKind !== "type" &&
      specifier.exportKind !== "type" &&
      [specifier.local, specifier.exported].some((name) =>
        COMPONENT_NAME.test(nameOf(name) ?? ""),
      ),
  );
}
