import {
  CLASS_FUNCTIONS,
  classSites,
  tokenFix,
  tokensOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import { list, map } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

function replacement(token: string, banned: string, to: string) {
  const variants = variantsOf(token);
  const utility = token.slice(variantOf(token).length);
  if (banned.endsWith(":")) {
    const variant = banned.slice(0, -1);
    if (
      !variants.includes(variant) ||
      variants.some((name) => name.startsWith("[@") && name.includes(variant))
    ) {
      return null;
    }
    const wanted = to.endsWith(":") && !to.includes(" ") ? variantsOf(to) : [];
    if (wanted.length === 0) {
      return { advice: to || "Remove it.", what: `the ${banned} variant` };
    }
    if (
      wanted
        .filter((name) => name !== variant)
        .every((name) => variants.includes(name))
    ) {
      return null;
    }
    const kept = variants.flatMap((name) =>
      name === variant ? wanted : [name],
    );
    return {
      fixed: `${[...new Set(kept)].join(":")}:${utility}`,
      what: `${banned} on its own`,
    };
  }
  const [, lead = "", bare = "", trail = ""] =
    /^(!?)(.*?)(!?)$/.exec(utility) ?? [];
  const wildcard = banned.endsWith("*");
  if (
    bare === to ||
    (wildcard ? !bare.startsWith(banned.slice(0, -1)) : bare !== banned)
  ) {
    return null;
  }
  if (!to || to.includes(" ")) {
    return { advice: to || "Remove it.", what: banned };
  }
  const written = `${variantOf(token)}${lead}${to}${trail}`;
  return wildcard
    ? { advice: `Write ${written}.`, what: banned }
    : { fixed: written, what: banned };
}

export const restrictedClasses = ratcheted(
  { classes: map({}), functions: list(CLASS_FUNCTIONS) },
  ({ options: { classes, functions }, report }) => {
    const rules = Object.entries(classes);
    if (rules.length === 0) {
      return {};
    }
    return classSites(functions, (strings) => {
      for (const string of strings) {
        for (const token of tokensOf(string.text)) {
          for (const [banned, to] of rules) {
            const found = replacement(token, banned, to);
            if (!found) {
              continue;
            }
            report({
              fix: found.fixed
                ? tokenFix(string, { [token]: found.fixed })
                : undefined,
              message: `${token} uses ${found.what}, which this project does not write. ${found.fixed ? `Write ${found.fixed}.` : found.advice}`,
              node: string.node,
            });
          }
        }
      }
    });
  },
  "classes",
);
