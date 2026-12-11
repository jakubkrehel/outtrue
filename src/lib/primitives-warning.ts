import { existsSync } from "node:fs";
import { join } from "node:path";

import { type Node } from "./ast.ts";
import { sourceOf } from "./imports.ts";
import { type Alias, HOME, type Project } from "./paths.ts";

function missingFolder(cwd: string, folder: string, alias: Alias) {
  if (existsSync(join(cwd, folder))) {
    return null;
  }
  const [root = ""] = folder.split("/");
  if (existsSync(join(cwd, root))) {
    return { folder, through: undefined };
  }
  const through = Object.entries(alias).find(
    ([, held]) => held !== "" && folder.startsWith(held),
  );
  return through ? { folder, through } : null;
}

export function primitivesMissing(
  cwd: string,
  folders: string[],
  alias: Alias,
) {
  return folders.every((folder) => missingFolder(cwd, folder, alias) !== null);
}

function unreadAlias(cwd: string, alias: Alias) {
  return Object.entries(alias).find(
    ([, held]) => held !== "" && !existsSync(join(cwd, held)),
  );
}

function atRoot(prefix: string) {
  return `When the code sits at the root, set settings["design-system"].alias to { "${prefix}": "" }.`;
}

function warningFor({ alias, primitives, root: cwd, source }: Project) {
  const missing = (primitives ?? [source(HOME)])
    .map((folder) => missingFolder(cwd, folder, alias))
    .find(Boolean);
  if (!missing) {
    const [prefix, target] = unreadAlias(cwd, alias) ?? [];
    return prefix === undefined
      ? null
      : {
          message: `${prefix} is read as ${target}, which does not exist, so an import through ${prefix} is not followed to its file. ${atRoot(prefix)}`,
          prefix,
        };
  }
  const { folder, through } = missing;
  const lead = primitives
    ? `primitives is set to ${folder}, which does not exist, so the rules that check primitives report nothing. Point it at the folder that holds yours.`
    : `No primitives folder is set and ${folder} does not exist, so the rules that check primitives report nothing. Set settings["design-system"].primitives to the folder that holds yours.`;
  if (!through) {
    return { message: lead, prefix: null };
  }
  const [prefix, target] = through;
  return {
    message: `${lead} ${prefix} is read as ${target}, which does not exist either. ${atRoot(prefix)}`,
    prefix,
  };
}

const holders = new Map<string, string>();

export function primitivesWarning(
  project: Project,
  program: Node,
  holder: string,
) {
  const warning = warningFor(project);
  const prefix = warning?.prefix;
  const imports = (program.body ?? []).some(
    (statement) => prefix && sourceOf(statement)?.startsWith(prefix),
  );
  if (!warning || (prefix !== null && !imports)) {
    return null;
  }
  // An editor lints in one long process, so the warning stays on the file and rule it first landed on.
  const first = holders.get(warning.message) ?? holder;
  holders.set(warning.message, first);
  return first === holder ? warning.message : null;
}
