import { type ClassString, tokensOf, variantsOf } from "./classes.ts";

const ELSEWHERE =
  /^(?:before|after|placeholder|file|marker|selection|first-line|first-letter|backdrop|details-content|\*{1,2}|\[&.*[_>+~].*)$/;

export function boxOf(token: string) {
  return variantsOf(token)
    .filter((variant) => ELSEWHERE.test(variant))
    .join(":");
}

export function statesOf(token: string) {
  return variantsOf(token).filter((variant) => !ELSEWHERE.test(variant));
}

export function toggled(strings: ClassString[]) {
  return new Set(
    strings.flatMap((string) =>
      string.conditional ? tokensOf(string.text) : [],
    ),
  );
}

export const OWN_PROPERTY: [RegExp, string][] = [
  [/^scale-/, "scale"],
  [/^translate-/, "translate"],
  [/^rotate-(?![xyz]-)/, "rotate"],
];
