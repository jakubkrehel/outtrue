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

test("leaves the helpers and fixtures in test folders out of the index", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md": "- Button: runs an action. `ui/button`\n",
    "src/design-system/components/button.tsx":
      "export default function Button() {\n  return <button />;\n}\n",
    "src/design-system/components/__tests__/render.tsx":
      'import { render } from "@testing-library/react";\n\nexport const mount = (node: React.ReactNode) => render(<div>{node}</div>);\n',
    "src/design-system/components/__fixtures__/rows.ts":
      'export const rows = [{ id: 1, name: "Ada" }];\n',
    "src/design-system/components/__mocks__/router.ts":
      "export const push = () => {};\n",
    "src/design-system/components/tests/helpers.ts":
      "export const helper = 1;\n",
  });

  expect(Object.values(result).flat()).toHaveLength(0);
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

test("finds a component listed as a link, in a table or under a heading", () => {
  const component =
    "export default function Fixture() {\n  return <div />;\n}\n";
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- [Button](components/button.tsx): runs an action.\n\n| Component | Use |\n| --- | --- |\n| Card | groups content |\n\n### Dialog\n\nAsks for a decision.\n\n- Kbd",
    "src/design-system/components/button.tsx": component,
    "src/design-system/components/card.tsx": component,
    "src/design-system/components/dialog.tsx": component,
    "src/design-system/components/kbd.tsx": component,
  });

  expect(result["src/design-system/components/button.tsx"]).toHaveLength(0);

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(0);

  expect(result["src/design-system/components/dialog.tsx"]).toHaveLength(0);

  expect(result["src/design-system/components/kbd.tsx"]).toHaveLength(0);
});

test("leaves a line whose file exists outside the primitives", () => {
  const result = lint(
    "index-in-sync",
    {
      "AGENTS.md":
        "## Design system\n\n- Index: `src/design-system/INDEX.md`\n- Tokens and variables: `src/design-system/styles/tokens.css`\n- Motion: shared springs. `@/design-system/motion`\n- Button: runs an action. `@/design-system/components/button`\n- Gone: was removed. `@/design-system/components/gone`\n",
      "src/design-system/INDEX.md": "# Primitives\n",
      "src/design-system/components/button.tsx":
        "export default function Fixture() {\n  return <button />;\n}\n",
      "src/design-system/motion.ts": "export const SPRING = 1;\n",
      "src/design-system/styles/tokens.css": ":root {}\n",
    },
    { index: "AGENTS.md" },
  );

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([
    "AGENTS.md lists @/design-system/components/gone and no component file matches it. Remove the line or fix the path.",
  ]);
});

test("reads the index in the primitives folder when the default one is missing", () => {
  const component =
    "export default function Fixture() {\n  return <div />;\n}\n";
  const result = lint(
    "index-in-sync",
    {
      "src/components/ui/INDEX.md": "1. Button: runs an action.\n",
      "src/components/ui/button.tsx": component,
      "src/components/ui/card.tsx": component,
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/components/ui/button.tsx"]).toHaveLength(0);

  expect(result["src/components/ui/card.tsx"]).toStrictEqual([
    "card has no line in src/components/ui/INDEX.md. Add a line that names it and says what it is for.",
  ]);
});

test("names the option when no index is found", () => {
  const component =
    "export default function Fixture() {\n  return <div />;\n}\n";
  const result = lint("index-in-sync", {
    "src/design-system/components/button.tsx": component,
  });

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([
    "src/design-system/INDEX.md does not exist. Create it with one line per component, or set index to the file that lists them.",
  ]);
});

test("asks for the index beside the primitives when src/design-system does not exist", () => {
  const result = lintBare("index-in-sync", {
    files: {
      "src/components/ui/button.tsx":
        "export default function Fixture() {\n  return <div />;\n}\n",
    },
    settings: { primitives: "src/components/ui" },
  });

  expect(result["src/components/ui/button.tsx"]).toStrictEqual([
    "src/components/ui/INDEX.md does not exist. Create it with one line per component, or set index to the file that lists them.",
  ]);
});

test("reports an index set to a folder instead of crashing", () => {
  const result = lint(
    "index-in-sync",
    {
      "src/design-system/INDEX.md": "- Button: runs an action.\n",
      "src/design-system/components/button.tsx":
        "export default function Fixture() {\n  return <div />;\n}\n",
    },
    { index: "src/design-system" },
  );

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([
    "src/design-system is a folder. Set index to the file in it that lists every component.",
  ]);
});

const COMPONENT = "export default function Fixture() {\n  return <div />;\n}\n";

test("reports an index line with nothing between its colon and its path", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "# Primitives\n\n- accordion: `@/design-system/components/accordion`\n- **Badge**: — `@/design-system/components/badge`\n1. Card: `@/design-system/components/card.tsx`\n- text: `@/design-system/components/text`\n- typography-classes: the classes `Text` and `Heading` share. `@/design-system/components/typography-classes`\n",
    "src/design-system/components/accordion.tsx": COMPONENT,
    "src/design-system/components/badge.tsx": COMPONENT,
    "src/design-system/components/card.tsx": COMPONENT,
    "src/design-system/components/text.tsx": COMPONENT,
    "src/design-system/components/typography-classes.ts":
      'export const TEXT = "text-sm";\n',
  });

  expect(result).toStrictEqual({
    "src/design-system/INDEX.md": [],
    "src/design-system/components/accordion.tsx": [
      "accordion has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    ],
    "src/design-system/components/badge.tsx": [
      "badge has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    ],
    "src/design-system/components/card.tsx": [
      "card has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    ],
    "src/design-system/components/text.tsx": [
      "text has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    ],
    "src/design-system/components/typography-classes.ts": [],
  });
});

test("counts code spans, a description after the path and a heading as a description", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- dialog: `DialogContent` for a confirm, `DialogPopup` for any other shape. `@/design-system/components/dialog`\n- field: `Field`, `FieldLabel` and `FieldError`. `@/design-system/components/field`\n- Select: picks one option from a short fixed list. Use Combobox once the list needs search. `ui/select`\n- Kbd: `Kbd`\n- Button — `ui/button`\n- Card: `ui/card` groups content\n- Toast: `ui/toast`\n\n### Toast\n\nTells a person what just happened.\n\n| Menu | opens actions | `ui/menu` |\n",
    "src/design-system/components/button.tsx": COMPONENT,
    "src/design-system/components/card.tsx": COMPONENT,
    "src/design-system/components/dialog.tsx": COMPONENT,
    "src/design-system/components/field.tsx": COMPONENT,
    "src/design-system/components/kbd.tsx": COMPONENT,
    "src/design-system/components/menu.tsx": COMPONENT,
    "src/design-system/components/select.tsx": COMPONENT,
    "src/design-system/components/toast.tsx": COMPONENT,
  });

  expect(Object.values(result).flat()).toStrictEqual([]);
});

test("leaves a bare line when descriptions is off", () => {
  const result = lint(
    "index-in-sync",
    {
      "src/design-system/INDEX.md":
        "- accordion: `@/design-system/components/accordion`\n",
      "src/design-system/components/accordion.tsx": COMPONENT,
    },
    { descriptions: false },
  );

  expect(result["src/design-system/components/accordion.tsx"]).toHaveLength(0);
});

test("counts a description on the lines after the path", () => {
  const result = lint("index-in-sync", {
    "src/design-system/INDEX.md":
      "- accordion: `@/design-system/components/accordion`\n  Expands and collapses sections.\n- badge: `@/design-system/components/badge`\n  - Shows a status or a count.\n- card: `@/design-system/components/card`\nGroups content on a surface.\n- popover: `@/design-system/components/popover`\n\n  Floats content beside its trigger.\n\n- dialog: `@/design-system/components/dialog`\n\n## Forms\n\n- Fields\n  - input: `@/design-system/components/input`\n  - textarea: `@/design-system/components/textarea`\n\n- tooltip: `@/design-system/components/tooltip`\n\nEvery primitive has a story.\n",
    "src/design-system/components/accordion.tsx": COMPONENT,
    "src/design-system/components/badge.tsx": COMPONENT,
    "src/design-system/components/card.tsx": COMPONENT,
    "src/design-system/components/dialog.tsx": COMPONENT,
    "src/design-system/components/input.tsx": COMPONENT,
    "src/design-system/components/popover.tsx": COMPONENT,
    "src/design-system/components/textarea.tsx": COMPONENT,
    "src/design-system/components/tooltip.tsx": COMPONENT,
  });

  expect(Object.values(result).flat()).toStrictEqual([
    "dialog has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    "input has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    "textarea has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
    "tooltip has no description in src/design-system/INDEX.md. Write what it is for between the colon and the path.",
  ]);
});
