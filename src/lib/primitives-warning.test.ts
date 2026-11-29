import { expect, test } from "vitest";

import { lintBare, oxlint } from "../rules/rule.test-utils.ts";

const files = {
  "src/app/page.tsx":
    'import { Button } from "@/components/ui/button";\n\nexport default function Fixture() {\n  return <Button className="bg-red-500" />;\n}\n',
};

test("says so when the primitives folder it was given does not exist", () => {
  const result = lintBare("layout-only-classname", {
    files,
    settings: { primitives: "src/componets/ui" },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "primitives is set to src/componets/ui, which does not exist",
  );
});

test("says so when no folder is set and the default one is missing", () => {
  const result = lintBare("layout-only-classname", { files });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "No primitives folder is set and src/design-system does not exist",
  );
});

test("resolves an aliased folder before looking for it", () => {
  const result = lintBare("layout-only-classname", {
    files,
    folders: ["src/components/ui"],
    options: { primitives: ["@/components/ui/"] },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "bg-red-500 restyles the component",
  );
});

test("leaves a package prefix alone", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      "src/app/page.tsx":
        'import { Button } from "@acme/ui/button";\n\nexport default function Fixture() {\n  return <Button className="mt-4" />;\n}\n',
    },
    options: { primitives: ["@acme/ui/"] },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("stays quiet for a rule that does not read primitives", () => {
  const result = lintBare("no-important", { files });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("says it once when several rules read the same missing folder", () => {
  const warnings = oxlint(
    {
      files: { ...files, "src/app/other.tsx": files["src/app/page.tsx"] },
      rules: {
        "layout-only-classname": undefined,
        "no-theme-overrides": undefined,
        "wrapped-libraries": undefined,
      },
      settings: { primitives: "src/componets/ui" },
    },
    (_directory, diagnostics) =>
      diagnostics.filter(({ message }) => message.includes("does not exist")),
  );

  expect(warnings).toHaveLength(1);
});

test("names the default folder the alias gives", () => {
  const result = lintBare("layout-only-classname", {
    files: { "app/page.tsx": files["src/app/page.tsx"] },
    settings: { alias: { "@/": "app/" } },
  });

  expect(result["app/page.tsx"]?.join("\n")).toContain(
    "No primitives folder is set and app/design-system does not exist",
  );
});

test("stays quiet in a package of a monorepo that has no primitives folder", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/components/ui/button.tsx":
        "export function Button() {\n  return null;\n}\n",
      "package.json": "{}",
      "packages/utils/package.json": "{}",
      "packages/utils/src/index.ts": "export const x = 1;\n",
    },
    settings: { primitives: "src/components/ui" },
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});
