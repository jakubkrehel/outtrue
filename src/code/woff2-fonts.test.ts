import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/woff2-fonts";

test("reports an uncompressed font", () => {
  const result = lint(rule, {
    "src/app/fonts.ts":
      'import localFont from "next/font/local";\n\nexport const inter = localFont({ src: "./Inter.ttf" });\n\nexport const mono = localFont({\n  src: [{ path: "./fonts/Mono.otf", weight: "400" }, { path: "./fonts/Mono.woff2" }],\n});\n',
  });

  expect(result["src/app/fonts.ts"]).toStrictEqual([
    "Inter.ttf is not compressed. Convert it to .woff2, which every current browser reads, and load that file.",
    "Mono.otf is not compressed. Convert it to .woff2, which every current browser reads, and load that file.",
  ]);
});

test("reports a .woff font, which next/font/local serves with no .woff2 beside it", () => {
  const result = lint(rule, {
    "src/app/fonts.ts":
      'import localFont from "next/font/local";\n\nexport const geist = localFont({ src: "./fonts/GeistVF.woff", variable: "--font-geist-sans" });\n',
  });

  expect(result["src/app/fonts.ts"]).toStrictEqual([
    "GeistVF.woff is larger than the same font as .woff2, which every current browser reads. Convert it to .woff2 and load that file.",
  ]);
});

test("leaves woff2 and a font loaded another way", () => {
  const result = lint(rule, {
    "src/app/fonts.ts":
      'import localFont from "next/font/local";\n\nexport const inter = localFont({ src: "./Inter.woff2" });\n',
    "src/app/og.ts":
      'import { localFont } from "@/og";\n\nexport const inter = localFont({ src: "./Inter.ttf" });\n',
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves test files, stories and fixtures, which do not ship", () => {
  const fonts =
    'import localFont from "next/font/local";\n\nexport const inter = localFont({ src: "./Inter.ttf" });\n';
  const result = lint(rule, {
    "src/app/fonts.test.ts": fonts,
    "test/fixtures/app/fonts.ts": fonts,
  });

  expect(result["src/app/fonts.test.ts"]).toHaveLength(0);
  expect(result["test/fixtures/app/fonts.ts"]).toHaveLength(0);
});

test("leaves a shadowed loader and still checks the imported alias", () => {
  const result = lint(rule, {
    "src/fonts.ts": [
      'import load from "next/font/local";',
      'export function preview(load) { return load({ src: "preview.ttf" }); }',
      'export const text = load({ src: "text.ttf" });',
    ].join("\n"),
  });
  expect(result["src/fonts.ts"]).toStrictEqual([
    "text.ttf is not compressed. Convert it to .woff2, which every current browser reads, and load that file.",
  ]);
});
