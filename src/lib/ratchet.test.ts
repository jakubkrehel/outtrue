import { expect, test } from "vitest";

import { lint, lintBare } from "../rules/rule.test-utils.ts";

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

test("a violation silenced by a comment does not count against the baseline", () => {
  const silenced = {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div>\n      {/* oxlint-disable-next-line design-system/no-important */}\n      <p className="!mt-0" />\n      <p className="!mb-0" />\n    </div>\n  );\n}\n',
  };

  const atBaseline = lint("no-important", silenced, {
    baseline: { "src/app/page.tsx": 1 },
  });

  expect(atBaseline["src/app/page.tsx"]).toHaveLength(0);

  const noBaseline = lint("no-important", silenced);

  expect(noBaseline["src/app/page.tsx"]).toHaveLength(1);
});

test("reads folders from the nearest package.json when linting from above it", () => {
  const result = lintBare("wrapped-libraries", {
    files: {
      "apps/web/package.json": "{}",
      "apps/web/src/app/page.tsx":
        'import { Slot } from "@radix-ui/react-slot";\n\nexport default Slot;\n',
      "apps/web/src/components/ui/button.tsx":
        'import { Slot } from "@radix-ui/react-slot";\n\nexport default Slot;\n',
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
        'import { Slot } from "@radix-ui/react-slot";\n\nexport default Slot;\n',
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
        'import { Slot } from "@radix-ui/react-slot";\n\nexport default Slot;\n',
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
