import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "vitest";

import { resolveImport } from "./imports.ts";

test("follows an alias only into a folder that exists under the root", () => {
  const directory = mkdtempSync(join(tmpdir(), "outtrue-"));

  try {
    mkdirSync(join(directory, "app"));

    const alias = { "@/": "src/", "~/": "app/" };

    expect(
      resolveImport("components/card.tsx", "@/lib/utils", alias, directory),
    ).toBeNull();

    expect(
      resolveImport("components/card.tsx", "~/lib/utils", alias, directory),
    ).toBe("app/lib/utils");

    expect(
      resolveImport(
        "components/card.tsx",
        "@/lib/utils",
        { "@/": "" },
        directory,
      ),
    ).toBe("lib/utils");

    expect(resolveImport("components/card.tsx", "@/lib/utils", alias)).toBe(
      "src/lib/utils",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("resolves a relative import and leaves a package", () => {
  const alias = { "@/": "src/" };

  expect(
    resolveImport("src/components/card.tsx", "../lib/utils", alias, "/none"),
  ).toBe("src/lib/utils");

  expect(
    resolveImport("src/components/card.tsx", "react", alias, "/none"),
  ).toBeNull();
});
