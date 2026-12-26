import { expect, test } from "vitest";

import { eslint, lintBare, oxlint } from "../rules/rule.test-utils.ts";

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

test("warns about a missing folder while checking an existing sibling", () => {
  const result = lintBare("layout-only-classname", {
    files,
    folders: ["src/components/ui"],
    settings: { primitives: ["src/componets/ui", "src/components/ui"] },
  });
  const messages = result["src/app/page.tsx"]?.join("\n");
  expect(messages).toContain("src/componets/ui, which does not exist");
  expect(messages).not.toContain("report nothing");
  expect(messages).toContain("bg-red-500 restyles the component");
});

test("activates primitive checks only when the default folder exists", () => {
  const page = "src/app/page.tsx";
  const fixture = {
    [page]: files[page].replace(
      "@/components/ui",
      "@/design-system/components",
    ),
  };
  const rule = "layout-only-classname";
  expect(lintBare(rule, { files: fixture })[page]).toStrictEqual([]);
  const found = lintBare(rule, {
    files: fixture,
    folders: ["src/design-system/components"],
  });
  expect(found[page]?.[0]).toContain("bg-red-500 restyles the component");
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
  const result = lintBare("no-important", {
    files,
    settings: { primitives: "src/componets/ui" },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("says it once when several rules read the same missing folder", () => {
  for (const linter of [oxlint, eslint]) {
    const warnings = linter(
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
  }
});

test("skips a missing default folder under a custom alias", () => {
  const result = lintBare("layout-only-classname", {
    files: { "app/page.tsx": files["src/app/page.tsx"] },
    settings: { alias: { "@/": "app/" } },
  });

  expect(result["app/page.tsx"]).toStrictEqual([]);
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

const rootFiles = {
  "components/site-header.tsx":
    'import { Button } from "@/components/ui/button";\n\nexport function SiteHeader() {\n  return <Button className="mt-4" />;\n}\n',
  "components/ui/button.tsx":
    'export function Button() {\n  return <button className="rounded-md" />;\n}\n',
  "package.json": "{}",
};

test("says so when the alias points into a src folder the project does not have", () => {
  const result = lintBare("layout-only-classname", {
    files: rootFiles,
    settings: { primitives: "@/components/ui" },
  });

  expect(Object.values(result).flat()).toStrictEqual([
    'primitives is set to src/components/ui, which does not exist. Point it at the folder that holds your primitives. @/ is read as src/, which does not exist either. When the code sits at the root, set settings["outtrue"].alias to { "@/": "" }.',
  ]);
});

test("skips an unconfigured project without a src folder", () => {
  const result = lintBare("layout-only-classname", { files: rootFiles });

  expect(Object.values(result).flat()).toStrictEqual([]);
});

test("reads a project with no src folder once the alias points at the root", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      ...rootFiles,
      "components/site-header.tsx":
        'import { Button } from "@/components/ui/button";\n\nexport function SiteHeader() {\n  return <Button className="bg-red-500" />;\n}\n',
    },
    settings: { alias: { "@/": "" }, primitives: "@/components/ui" },
  });

  expect(result["components/site-header.tsx"]).toHaveLength(1);

  expect(result["components/site-header.tsx"]?.join("\n")).toContain(
    "bg-red-500 restyles the component",
  );
});

test("stays quiet at a workspace root that has no src folder", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/components/ui/button.tsx":
        "export function Button() {\n  return null;\n}\n",
      "package.json": '{ "workspaces": ["apps/*"] }',
      "scripts/release.ts": "export const x = 1;\n",
    },
    settings: { primitives: "src/components/ui" },
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a package prefix alone in a project with a package.json", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      "package.json": "{}",
      "src/app/page.tsx":
        'import { Button } from "@acme/ui/button";\n\nexport default function Fixture() {\n  return <Button className="mt-4" />;\n}\n',
    },
    options: { primitives: ["@acme/ui/"] },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("stays quiet at a root that is not a workspace when the code sits in a folder below", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      "frontend/package.json": "{}",
      "frontend/src/components/ui/button.tsx":
        "export function Button() {\n  return null;\n}\n",
      "package.json": '{ "devDependencies": { "husky": "9" } }',
      "scripts/release.ts": "export const x = 1;\n",
    },
    settings: { primitives: "src/components/ui" },
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("says so when imports go through an alias into a src folder the project does not have", () => {
  const result = lintBare("layout-only-classname", {
    files: rootFiles,
    settings: { primitives: "components/ui" },
  });

  expect(result["components/ui/button.tsx"]).toHaveLength(0);

  expect(result["components/site-header.tsx"]).toStrictEqual([
    '@/ is read as src/, which does not exist, so an import through @/ is not followed to its file. When the code sits at the root, set settings["outtrue"].alias to { "@/": "" }.',
  ]);
});

test("stays quiet about the alias when no file imports through it", () => {
  const result = lintBare("layout-only-classname", {
    files: {
      ...rootFiles,
      "components/site-header.tsx":
        'import { Button } from "./ui/button";\n\nexport function SiteHeader() {\n  return <Button className="mt-4" />;\n}\n',
    },
    settings: { primitives: "components/ui" },
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});
