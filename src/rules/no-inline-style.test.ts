import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports fixed values and leaves computed ones", () => {
  const result = lint("no-inline-style", {
    "src/app/page.tsx":
      'export default function Fixture({ width }: { width: number }) {\n  return <div style={{ padding: 4, width, "--gap": "1px" }} />;\n}\n',
    "src/app/motion.tsx":
      'import { motion } from "motion/react";\nexport default function Fixture() {\n  return (\n    <motion.div style={{ x: 0 }} />\n  );\n}\n',
    "src/app/image.tsx":
      'import { ImageResponse } from "next/og";\n\nexport const response = ImageResponse;\nexport default function Fixture() {\n  return (\n    <div style={{ display: "flex" }} />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "style sets padding to a fixed value",
  );

  expect(result["src/app/motion.tsx"]).toHaveLength(0);

  expect(result["src/app/image.tsx"]).toHaveLength(0);
});

test("leaves a color to no-raw-values", () => {
  const result = lint("no-inline-style", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return <div style={{ color: "#fff", background: "oklch(0.7 0.1 250)" }} />;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("skips an email, which is styled inline", () => {
  const result = lint("no-inline-style", {
    "src/emails/welcome.tsx":
      'import { Column, Row } from "@react-email/components";\n\nexport default function Email() {\n  return (\n    <Row>\n      <Column style={{ verticalAlign: "middle" }} />\n    </Row>\n  );\n}\n',
    "src/emails/invite.tsx":
      'import { Text } from "react-email";\n\nexport default function Email() {\n  return <Text style={{ fontSize: "14px" }}>Join</Text>;\n}\n',
  });

  expect(result).toStrictEqual({
    "src/emails/invite.tsx": [],
    "src/emails/welcome.tsx": [],
  });
});

test("skips an image, an email or a PDF rendered through any of their packages", () => {
  const result = lint("no-inline-style", {
    "src/app/og.tsx":
      'import { ImageResponse } from "@vercel/og";\n\nexport default function Image() {\n  return new ImageResponse(<div style={{ padding: 48 }} />);\n}\n',
    "src/emails/join.tsx":
      'import { Button } from "@react-email/button";\n\nexport default function Email() {\n  return <Button style={{ padding: "12px 20px" }}>Join</Button>;\n}\n',
    "src/pdf/invoice.tsx":
      'import { Page, View } from "@react-pdf/renderer";\n\nexport default function Invoice() {\n  return (\n    <Page>\n      <View style={{ padding: 24 }} />\n    </Page>\n  );\n}\n',
  });

  expect(result).toStrictEqual({
    "src/app/og.tsx": [],
    "src/emails/join.tsx": [],
    "src/pdf/invoice.tsx": [],
  });
});

test("reports a color that reads a variable, which no-raw-values leaves", () => {
  const result = lint("no-inline-style", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return <div style={{ color: "hsl(var(--primary))" }} />;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "style sets color to a fixed value. Use a class or a token, and keep style for values computed at runtime.",
  ]);
});

test("skips a test or a story, which may render without the stylesheet", () => {
  const result = lint("no-inline-style", {
    "src/components/list.test.tsx":
      'export function Harness() {\n  return <div style={{ height: 400, overflowY: "auto" }} />;\n}\n',
    "src/components/card.stories.tsx":
      "export function Padded() {\n  return <div style={{ padding: 24 }} />;\n}\n",
  });

  expect(result).toStrictEqual({
    "src/components/card.stories.tsx": [],
    "src/components/list.test.tsx": [],
  });
});

test("leaves a longhand that an inline shorthand beside it would reset", () => {
  const result = lint("no-inline-style", {
    "src/app/stamp.tsx":
      'const HOLES = "radial-gradient(circle, #000 6px, #0000 6.5px)";\n\nexport function Stamp({ src, tint }: { src: string; tint: string }) {\n  return (\n    <div style={{ mask: HOLES, maskComposite: "exclude" }}>\n      <div style={{ background: `url(${src})`, backgroundSize: "cover" }} />\n      <div style={{ border: `1px solid ${tint}`, borderTopWidth: 2, borderRadius: 8 }} />\n      <div style={{ transform: `rotate(${tint})`, transformOrigin: "top" }} />\n    </div>\n  );\n}\n',
    "src/app/solid.tsx":
      'export function Rule(props: { edge: string }) {\n  return <hr style={{ "border-top": props.edge, "border-top-width": "2px" }} />;\n}\n',
  });

  expect(result).toStrictEqual({
    "src/app/solid.tsx": [],
    "src/app/stamp.tsx": [
      "style sets borderRadius to a fixed value. Use a class or a token, and keep style for values computed at runtime.",
      "style sets transformOrigin to a fixed value. Use a class or a token, and keep style for values computed at runtime.",
    ],
  });
});

test("names the class for a keyword value in a project with Tailwind", () => {
  const code =
    'export default function Fixture() {\n  return (\n    <svg style={{ display: "flex", color: "currentColor", opacity: 0.6, width: "100%", aspectRatio: "1 / 1", padding: 4 }} />\n  );\n}\n';
  const tailwind = lint("no-inline-style", {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^4.1.0" },
    }),
    "src/app/page.tsx": code,
  });

  expect(tailwind["src/app/page.tsx"]).toStrictEqual([
    "style sets display to flex. Use the class flex instead, and keep style for values computed at runtime.",
    "style sets color to currentColor. Use the class text-current instead, and keep style for values computed at runtime.",
    "style sets opacity to 0.6. Use the class opacity-60 instead, and keep style for values computed at runtime.",
    "style sets width to 100%. Use the class w-full instead, and keep style for values computed at runtime.",
    "style sets aspectRatio to 1 / 1. Use the class aspect-square instead, and keep style for values computed at runtime.",
    "style sets padding to a fixed value. Use a class or a token, and keep style for values computed at runtime.",
  ]);

  const plain = lint("no-inline-style", { "src/app/page.tsx": code });

  expect(plain["src/app/page.tsx"]?.[0]).toBe(
    "style sets display to a fixed value. Use a class or a token, and keep style for values computed at runtime.",
  );
});
