import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-link-in-button-part";

const page = (body: string) =>
  `import { Dialog } from "@base-ui/react/dialog";\nimport { Tooltip } from "@base-ui/react/tooltip";\nimport Link from "next/link";\n\nexport default function Fixture({ link }: { link: React.ReactElement }) {\n  return (\n    <Dialog.Root>\n      ${body}\n    </Dialog.Root>\n  );\n}\n\nexport const used = [Tooltip, Link];\n`;

test("reports a close button rendered as a link", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<Dialog.Close nativeButton={false} render={<Link href="/pricing">Pricing</Link>} />\n      <Dialog.Close render={<a href="/docs" />}>Docs</Dialog.Close>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Dialog.Close> is a button, so rendering it as <Link> makes one element both a link and a button. Render <Link> on its own and do the button's work in its onClick.",
    "<Dialog.Close> is a button, so rendering it as <a> makes one element both a link and a button. Render <a> on its own and do the button's work in its onClick.",
  ]);
});

test("reads a render function", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Dialog.Close render={(props) => <a {...props} href="/docs" />} />',
        '<Dialog.Close render={(props) => (\n        <Link {...props} href="/pricing" />\n      )} />',
        '<Dialog.Close render={(props) => <button {...props} type="button" />} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<Dialog.Close> is a button, so rendering it as <a> makes one element both a link and a button. Render <a> on its own and do the button's work in its onClick.",
    "<Dialog.Close> is a button, so rendering it as <Link> makes one element both a link and a button. Render <Link> on its own and do the button's work in its onClick.",
  ]);
});

test("leaves other parts, other renders and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Dialog.Close render={<button type="button" />} />',
        "<Dialog.Close render={link} />",
        '<Tooltip.Trigger render={<Link href="/docs" />} />',
        '<Sheet.Close render={<Link href="/docs" />} />',
        "<Dialog.Close render={<a />} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the components option", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx":
        'import Link from "next/link";\n\nexport default function Fixture() {\n  return <DialogClose render={<Link href="/pricing" />} />;\n}\n',
    },
    { components: ["DialogClose"] },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("reads a single unconditional return in a render callback", () => {
  const result = lint(rule, {
    "src/page.tsx":
      page(`<Dialog.Close render={props => { return <a {...props} href="/docs" />; }} />
  <Dialog.Close render={props => { if (visible) return <a {...props} />; return null; }} />`),
  });
  expect(result["src/page.tsx"]).toHaveLength(1);
});
