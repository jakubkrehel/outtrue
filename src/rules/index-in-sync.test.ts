import { expect, test } from "vitest";

import { lint, lintBare } from "./rule.test-utils.ts";

test("reports a missing component and a stale line", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- Button: runs an action. `ui/button`\n- Gone: was removed. `ui/gone`\n",
    "src/design-system/components/button.tsx":
      'export default function Fixture() {\n  return (\n    <button type="button">Save</button>\n  );\n}\n',
    "src/design-system/components/card.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
  });

  expect(result["src/design-system/components/button.tsx"]).toHaveLength(1);

  expect(
    result["src/design-system/components/button.tsx"]?.join("\n"),
  ).toContain("lists ui/gone and no component file matches it");

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(1);

  expect(result["src/design-system/components/card.tsx"]?.join("\n")).toContain(
    "card has no line in src/design-system/INDEX.md",
  );
});

test("finds a bold label and a name cased differently from its file", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- **Card**: groups content.\n- InputOTP: a one-time code.\n",
    "src/design-system/components/card.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
    "src/design-system/components/input-otp.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
  });

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(0);

  expect(result["src/design-system/components/input-otp.tsx"]).toHaveLength(0);
});

test("matches a line that names the file with its extension", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- Button: runs an action. `components/button.tsx`\n- Card: groups content. `@/design-system/components/card.jsx`\n- Gone: was removed. `components/gone.tsx`\n",
    "src/design-system/components/button.tsx":
      "export default function Fixture() {\n  return <button />;\n}\n",
    "src/design-system/components/card.tsx":
      "export default function Fixture() {\n  return <div />;\n}\n",
  });

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([
    "src/design-system/INDEX.md lists components/gone.tsx and no component file matches it. Remove the line or fix the path.",
  ]);

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(0);
});

test("reads the index beside the default folder the alias gives", () => {
  const result = lintBare("index-in-sync", {
    files: {
      "app/design-system/INDEX.md": "- Button: runs an action. `ui/button`\n",
      "app/design-system/components/button.tsx":
        "export default function Fixture() {\n  return <div />;\n}\n",
      "app/design-system/components/card.tsx":
        "export default function Fixture() {\n  return <div />;\n}\n",
    },
    settings: { alias: { "@/": "app/" } },
  });

  expect(result["app/design-system/components/button.tsx"]).toHaveLength(0);

  expect(result["app/design-system/components/card.tsx"]?.join("\n")).toContain(
    "card has no line in app/design-system/INDEX.md",
  );
});

test("only reads a line whose code span names a file as an entry", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- Button: runs an action. `components/button`\n- Package manager: `pnpm`\n- Node: `22.18`\n- Pages live in: `src/app`\n- Gone: was removed. `components/gone.tsx`\n",
    "src/app/page.tsx": "export default function Page() {\n  return null;\n}\n",
    "src/design-system/components/button.tsx":
      "export default function Fixture() {\n  return <button />;\n}\n",
  });

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([
    "src/design-system/INDEX.md lists components/gone.tsx and no component file matches it. Remove the line or fix the path.",
  ]);
});
