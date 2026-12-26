import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vitest";

import {
  both,
  eslint,
  lint,
  lintBare,
  oxlint,
} from "../rules/rule.test-utils.ts";

const files = {
  "src/app/page.tsx":
    'export default function Fixture() {\n  return (\n    <div className="!mt-0 !mb-0" />\n  );\n}\n',
};

test("a file at its baseline count passes", () => {
  const result = lint("no-important", files, {
    baseline: { "src/app/page.tsx": 2 },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("a file over its baseline count reports every violation", () => {
  const result = lint("no-important", files, {
    baseline: { "src/app/page.tsx": 1 },
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("a file under its baseline count asks for the count to be lowered", () => {
  const result = lint("no-important", files, {
    baseline: { "src/app/page.tsx": 3 },
  });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "Lower the baseline to 2",
  );
});

function important(linter: typeof oxlint, code: string, allowed?: number) {
  return linter(
    {
      files: { "src/app/page.tsx": code },
      rules: {
        "no-important":
          allowed === undefined
            ? undefined
            : { baseline: { "src/app/page.tsx": allowed } },
      },
    },
    (_directory, diagnostics) => diagnostics.map(({ message }) => message),
  );
}

const silencedBy = (comment: string) =>
  `export default function Fixture() {\n  return (\n    <div>\n      {/* ${comment} outtrue/no-important */}\n      <p className="!mt-0" />\n      <p className="!mb-0" />\n    </div>\n  );\n}\n`;

test("a violation silenced by a comment does not count against the baseline", () => {
  const silenced = silencedBy("oxlint-disable-next-line");

  expect(important(oxlint, silenced, 1)).toHaveLength(0);

  expect(important(oxlint, silenced)).toHaveLength(1);
});

test("a violation silenced by an eslint-disable comment does not count in either linter", () => {
  const silenced = {
    "src/app/page.tsx": silencedBy("eslint-disable-next-line"),
  };

  const atBaseline = lint("no-important", silenced, {
    baseline: { "src/app/page.tsx": 1 },
  });

  expect(atBaseline["src/app/page.tsx"]).toHaveLength(0);

  const noBaseline = lint("no-important", silenced);

  expect(noBaseline["src/app/page.tsx"]).toHaveLength(1);

  const lowered = lint("no-important", silenced, {
    baseline: { "src/app/page.tsx": 2 },
  });

  expect(lowered["src/app/page.tsx"]?.join("\n")).toContain(
    "Lower the baseline to 1",
  );
});

test("ESLint excludes quoted rule IDs from the baseline count", () => {
  for (const quote of ["'", '"']) {
    const code = silencedBy("eslint-disable-next-line").replace(
      "outtrue/no-important",
      `${quote}outtrue/no-important${quote}`,
    );
    expect(important(eslint, code, 1)).toStrictEqual([]);
  }
});

test("ESLint leaves an oxlint-disable comment unread", () => {
  expect(
    important(eslint, silencedBy("oxlint-disable-next-line")),
  ).toHaveLength(2);
});

test("reads folders from the nearest package.json when linting from above it", () => {
  const result = lintBare("wrapped-libraries", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/page.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
      "apps/web/src/components/ui/button.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
    },
    settings: { primitives: "src/components/ui" },
  });

  expect(result["apps/web/src/components/ui/button.tsx"]).toHaveLength(0);

  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(1);
});

test("keys the baseline by the path from where the linter runs", () => {
  const result = lintBare("no-important", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/page.tsx":
        'export default function Fixture() {\n  return <div className="!mt-0" />;\n}\n',
    },
    options: { baseline: { "apps/web/src/app/page.tsx": 1 } },
  });

  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(0);
});

test("takes the shared primitives setting as an import prefix", () => {
  const result = lint(
    "wrapped-libraries",
    {
      "src/components/ui/button.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
    },
    undefined,
    { primitives: "@/components/ui/" },
  );

  expect(result["src/components/ui/button.tsx"]).toHaveLength(0);
});

test("reads the alias from the shared setting", () => {
  const result = lint(
    "layout-only-classname",
    {
      "app/components/ui/button.tsx":
        'import { Slot } from "@radix-ui/react-slot";\n\nexport default function Button() {\n  return <Slot className="rounded-md" />;\n}\n',
      "app/routes/home.tsx":
        'import { Button } from "~/components/ui/button";\n\nexport default function Fixture() {\n  return <Button className="bg-red-500" />;\n}\n',
    },
    undefined,
    { alias: { "~/": "app/" }, primitives: "~/components/ui" },
  );

  expect(result["app/routes/home.tsx"]).toHaveLength(1);
});

test("reads the class functions from the shared setting", () => {
  const result = lint(
    "no-important",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <div>{tv("!mt-0")}</div>;\n}\n',
    },
    undefined,
    { functions: ["tv"] },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("reads the copy terms from the shared setting", () => {
  const result = both(
    {
      args: ["--fix"],
      files: {
        "src/app/page.tsx":
          "export default function Fixture() {\n  return <p>Fast -- and small</p>;\n}\n",
      },
      rules: { "outtrue/smart-punctuation": undefined },
      settings: { terms: { "—": "–" } },
    },
    (directory) => readFileSync(join(directory, "src/app/page.tsx"), "utf8"),
  );

  expect(result).toBe(
    "export default function Fixture() {\n  return <p>Fast – and small</p>;\n}\n",
  );
});

test("counts every violation when the baseline is switched off", () => {
  process.env["OUTTRUE_BASELINE"] = "off";

  try {
    const result = lint("no-important", files, {
      baseline: { "src/app/page.tsx": 3 },
    });

    expect(result["src/app/page.tsx"]).toHaveLength(2);
  } finally {
    delete process.env["OUTTRUE_BASELINE"];
  }
});

const monorepo = {
  "apps/web/package.json": "{}",
  "apps/web/src/app/page.tsx":
    'import { Dialog } from "@base-ui/react/dialog";\nimport Button from "@/design-system/components/button";\n\nexport default function Page() {\n  return (\n    <Dialog.Root>\n      <Button className="bg-red-500" />\n    </Dialog.Root>\n  );\n}\n',
  "apps/web/src/design-system/components/button.tsx":
    'export default function Button() {\n  return <button className="rounded-md" />;\n}\n',
  "apps/web/src/design-system/components/dialog.tsx":
    'import { Dialog as Base } from "@base-ui/react/dialog";\n\nexport default function Dialog() {\n  return <Base.Root />;\n}\n',
  "package.json": "{}",
};

const WRITTEN = "apps/web/src/design-system/components";

const DEPRECATED = `outtrue: ${WRITTEN} is written from the repo root, which is deprecated. Folders are read from the nearest package.json, here apps/web, so write src/design-system/components.`;

function withOutput(
  rule: string,
  project: {
    files: Record<string, string>;
    options?: Record<string, unknown>;
    settings?: Record<string, unknown>;
  },
) {
  return both(
    {
      files: project.files,
      rules: { [rule]: project.options },
      settings: project.settings,
    },
    (_directory, diagnostics, { status, stderr }) => ({
      messages: diagnostics
        .filter(({ code }) => code === `outtrue(${rule})`)
        .map(({ filename, message }) => `${filename}: ${message}`),
      status,
      stderr,
    }),
  );
}

test("still reads a primitives setting written from the repo root and says how to write it now", () => {
  const result = withOutput("wrapped-libraries", {
    files: monorepo,
    settings: { primitives: WRITTEN },
  });

  expect(result.messages).toStrictEqual([
    "apps/web/src/app/page.tsx: @base-ui/react/dialog is a library the design system wraps. Import the primitive from src/design-system/components, or add one there.",
  ]);

  expect(result.stderr.split(DEPRECATED)).toHaveLength(2);
});

test("says a folder is deprecated without failing the run", () => {
  const result = withOutput("one-way-imports", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/page.tsx": "export default 1;\n",
    },
    options: { layers: ["apps/web/src/ui", "apps/web/src/app"] },
  });

  expect(result.messages).toHaveLength(0);

  expect(result.status).toBe(0);

  expect(result.stderr).toContain("so write src/ui.");
});

test("still reads a primitives option written from the repo root", () => {
  const result = withOutput("layout-only-classname", {
    files: monorepo,
    options: { primitives: [WRITTEN] },
  });

  expect(result.messages.join("\n")).toContain(
    "bg-red-500 restyles the component",
  );

  expect(result.stderr).toContain(DEPRECATED);
});

test("still reads layers written from the repo root", () => {
  const result = lintBare("one-way-imports", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/thing.ts": "export default 1;\n",
      "apps/web/src/ui/card.tsx":
        'import thing from "@/app/thing";\n\nexport default thing;\n',
    },
    options: { layers: ["apps/web/src/ui", "apps/web/src/app"] },
  });

  expect(result["apps/web/src/ui/card.tsx"]).toStrictEqual([
    "src/ui sits below src/app and can't import from it. Move @/app/thing out of src/app, or pass what this needs through props.",
  ]);
});

test("looks past a package.json that does not sit beside the source folder", () => {
  const result = lintBare("wrapped-libraries", {
    files: {
      ...monorepo,
      "apps/web/src/app/package.json": '{"type":"module"}',
      "apps/web/src/design-system/package.json": "{}",
    },
  });

  expect(
    result["apps/web/src/design-system/components/dialog.tsx"],
  ).toHaveLength(0);

  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(1);
});

test("finds the package by the first folder of the primitives setting", () => {
  const result = lintBare("wrapped-libraries", {
    files: {
      "apps/web/app/page.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
      "apps/web/components/ui/button.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
      "apps/web/package.json": "{}",
    },
    settings: { primitives: "components/ui" },
  });

  expect(result["apps/web/components/ui/button.tsx"]).toHaveLength(0);

  expect(result["apps/web/app/page.tsx"]).toHaveLength(1);
});

test("the default primitives folder follows the alias", () => {
  const aliased = {
    "app/design-system/components/button.tsx":
      'import { Slot } from "@radix-ui/react-slot";\n\nexport default function Button() {\n  return <Slot className="rounded-md" />;\n}\n',
    "app/page.tsx":
      'import Button from "@/design-system/components/button";\n\nexport default function Page() {\n  return <Button className="text-red-500" />;\n}\n',
  };
  const alias = { "@/": "app/" };

  expect(
    lintBare("layout-only-classname", { files: aliased, options: { alias } })[
      "app/page.tsx"
    ],
  ).toHaveLength(1);

  expect(
    lintBare("layout-only-classname", { files: aliased, settings: { alias } })[
      "app/page.tsx"
    ],
  ).toHaveLength(1);

  expect(
    lintBare("wrapped-libraries", { files: aliased, settings: { alias } })[
      "app/design-system/components/button.tsx"
    ],
  ).toHaveLength(0);
});

test("reads an alias written from the current folder, as tsconfig paths are", () => {
  const dialog =
    'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n';
  const wrapped = lintBare("wrapped-libraries", {
    files: {
      "src/app/page.tsx": dialog,
      "src/design-system/dialog.tsx": dialog,
    },
    settings: { alias: { "@/": "./src/" } },
  });

  expect(wrapped["src/design-system/dialog.tsx"]).toHaveLength(0);

  expect(wrapped["src/app/page.tsx"]?.join("\n")).toContain(
    "Import the primitive from src/design-system,",
  );

  const restyled = lintBare("layout-only-classname", {
    files: {
      "app/page.tsx":
        'import { Button } from "@/components/ui/button";\n\nexport default function Page() {\n  return <Button className="bg-red-500" />;\n}\n',
      "components/ui/button.tsx":
        "export function Button({ className }: { className?: string }) {\n  return <button className={className} />;\n}\n",
      "package.json": "{}\n",
    },
    settings: { alias: { "@/": "./" }, primitives: "@/components/ui" },
  });

  expect(restyled["app/page.tsx"]).toHaveLength(1);
});

const disabledLines = (comment: string) =>
  `/* ${comment} outtrue/no-important */ const before = <div className="!p-4" />;\nconst after = <div className="!m-4" />; /* ${comment} outtrue/no-important */\n\nexport default [before, after];\n`;

test("counts a block disable-line comment before the code as Oxlint does", () => {
  expect(
    important(oxlint, disabledLines("oxlint-disable-line"), 1),
  ).toHaveLength(0);

  expect(
    important(oxlint, disabledLines("eslint-disable-line"), 1),
  ).toHaveLength(0);
});

test("counts a block disable-line comment before the code as ESLint does", () => {
  const code = `export const first = 1;\n${disabledLines("eslint-disable-line")}`;

  expect(important(eslint, code)).toHaveLength(0);

  expect(important(eslint, code, 1)).toStrictEqual([
    "src/app/page.tsx has 0 of the 1 violations its baseline allows. Lower the baseline to 0 so it only shrinks.",
  ]);
});

test("finds the package by the default folder when the alias is empty", () => {
  const result = lintBare("wrapped-libraries", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/page.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
      "apps/web/src/design-system/button.tsx":
        'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n',
    },
    settings: { alias: {} },
  });

  expect(result["apps/web/src/design-system/button.tsx"]).toHaveLength(0);

  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(1);
});

test("a report on the whole file sits on its first line under a leading comment", () => {
  const places = both(
    {
      files: {
        "src/design-system/components/pricing-card.tsx":
          "// The card on the pricing page.\n\nexport const PricingCard = null;\n",
      },
      rules: { "primitive-naming": undefined },
    },
    (_directory, diagnostics) =>
      diagnostics.map(({ column, line }) => `${line}:${column}`),
  );

  expect(places).toStrictEqual(["1:1"]);
});

test("leaves out a setting its option can't take and says what to write", () => {
  const result = withOutput("known-tokens", {
    files: {
      "src/app/globals.css": "@theme {\n  --color-fg: #111;\n}\n",
      "src/app/page.tsx":
        'export default function Page() {\n  return <p className="text-fg" />;\n}\n',
    },
    settings: { theme: "src/app/globals.css" },
  });

  expect(result).toStrictEqual({
    messages: [],
    status: 0,
    stderr:
      'outtrue: settings["outtrue"].theme is "src/app/globals.css", which is not a list of strings, so it is left out. Write ["src/app/globals.css"].\n',
  });
});

test("reads only the shared keys from settings and says so for any other", () => {
  const result = both(
    {
      files: {
        "src/app/page.tsx":
          'import { m } from "motion/react";\n\n// Follows the pointer\nexport default function Page(props: { on: () => void }) {\n  return <m.div onPan={props.on} />;\n}\n',
      },
      rules: {
        "outtrue/no-comments": undefined,
        "outtrue/touch-action-on-drag": undefined,
      },
      settings: { allow: [".*"], elements: { button: "Button" } },
    },
    (_directory, diagnostics, { status, stderr }) => ({
      codes: diagnostics.map(({ code }) => code).toSorted(),
      status,
      stderr,
    }),
  );

  expect(result.codes).toStrictEqual([
    "outtrue(no-comments)",
    "outtrue(touch-action-on-drag)",
  ]);

  expect(result.stderr).toContain(
    'outtrue: settings["outtrue"].allow is not a shared setting, so it is left out. Set it in the options of the rule that takes it.',
  );
});

test("reads no theme from a folder", () => {
  const result = withOutput("known-tokens", {
    files: {
      "src/app/globals.css": "@theme {\n  --color-fg: #111;\n}\n",
      "src/app/page.tsx":
        'export default function Page() {\n  return <p className="text-fg" />;\n}\n',
    },
    options: { theme: ["src/app"] },
  });

  expect(result).toStrictEqual({ messages: [], status: 0, stderr: "" });
});

test("skips a file in a test folder", () => {
  const slot =
    'import { Dialog } from "@radix-ui/react-dialog";\n\nexport default Dialog;\n';
  const result = lint("wrapped-libraries", {
    "src/app/__tests__/page.tsx": slot,
    "src/app/page.tsx": slot,
    "src/components/fixture.test.mts": slot,
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/__tests__/page.tsx"]).toHaveLength(0);

  expect(result["src/components/fixture.test.mts"]).toHaveLength(0);
});

test("skips a package of its own inside a test folder", () => {
  const font =
    'export const preload = <link rel="preload" as="font" href="/Inter.woff2" />;\n';
  const result = lint("outtrue/font-preload-crossorigin", {
    "packages/registry/test/fixtures/app/package.json": "{}",
    "packages/registry/test/fixtures/app/src/app/fonts.tsx": font,
    "src/app/fonts.tsx": font,
  });

  expect(result["src/app/fonts.tsx"]).toHaveLength(1);

  expect(
    result["packages/registry/test/fixtures/app/src/app/fonts.tsx"],
  ).toHaveLength(0);
});
