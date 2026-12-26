import { expect, test } from "vitest";
import { lint } from "../rules/rule.test-utils.ts";

const page = "src/app/page.tsx";
function contrast(css: string, attributes = "") {
  return lint(
    "text-contrast",
    {
      [page]: `export default () => <p class="text-ink bg-white" ${attributes}>Text</p>;`,
      "src/app/globals.css": '@import "tailwindcss";' + css,
    },
    { level: "AA" },
  )[page];
}

test("skips unresolved CSS imports and Solid classList overrides", () => {
  const theme = "@theme { --color-ink:#ccc }";
  expect(contrast(theme)).toHaveLength(1);
  expect(contrast('@import "./missing.css";' + theme)).toStrictEqual([]);
  expect(contrast(theme, "classList={{hidden:true}}")).toStrictEqual([]);
});

test("checks the dark branch of light-dark without a dark selector", () => {
  expect(
    contrast(
      ":root {color-scheme:light dark;} @theme {--color-ink:light-dark(#000,#eee);} ",
    )?.[0],
  ).toContain("1.16:1");
});
