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

test("leaves woff2 and a font loaded another way", () => {
  const result = lint(rule, {
    "src/app/fonts.ts":
      'import localFont from "next/font/local";\n\nexport const inter = localFont({ src: "./Inter.woff2" });\n',
    "src/app/og.ts":
      'import { localFont } from "@/og";\n\nexport const inter = localFont({ src: "./Inter.ttf" });\n',
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});
