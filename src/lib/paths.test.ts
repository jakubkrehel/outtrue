import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "vitest";

import { packageRoot, primitivesByName, SETTLED } from "./paths.ts";

test("sees a primitive added to a subfolder while the process runs", async () => {
  const directory = mkdtempSync(join(tmpdir(), "outtrue-"));
  const components = join(directory, "src/design-system/components");

  try {
    mkdirSync(components, { recursive: true });

    writeFileSync(join(components, "card.tsx"), "");

    const before = primitivesByName(directory, ["src/design-system"]);

    expect([...before.keys()]).toStrictEqual(["card"]);

    expect(primitivesByName(directory, ["src/design-system"])).toBe(before);

    writeFileSync(join(components, "button.tsx"), "");

    mkdirSync(join(components, "forms"));

    writeFileSync(join(components, "forms/input.tsx"), "");

    await new Promise((resolve) => {
      setTimeout(resolve, SETTLED * 2);
    });

    expect([
      ...primitivesByName(directory, ["src/design-system"]).keys(),
    ]).toStrictEqual(["button", "card", "input"]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("resolves the same file again from another lint root", () => {
  const directory = mkdtempSync(join(tmpdir(), "outtrue-"));
  const file = join(directory, "apps/web/src/app/page.tsx");

  try {
    mkdirSync(join(directory, "apps/web/src/app"), { recursive: true });

    writeFileSync(join(directory, "apps/web/package.json"), "{}");

    expect(packageRoot(directory, file, ["src"])).toBe(
      join(directory, "apps/web"),
    );

    expect(packageRoot(join(directory, "apps/web/src"), file, ["src"])).toBe(
      join(directory, "apps/web/src"),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
