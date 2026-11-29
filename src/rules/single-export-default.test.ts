import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a lone component that is not a default function", () => {
  const result = lint("single-export-default", {
    "src/components/card.tsx":
      "export function Card() {\n  return <div />;\n}\n",
    "src/components/frame.tsx":
      "export default function Fixture() {\n  return (\n    <div />\n  );\n}\n",
    "src/components/parts.tsx":
      "export const LIMIT = 3;\n\nexport function Part() {\n  return <div />;\n}\n",
  });

  expect(result["src/components/card.tsx"]).toHaveLength(1);

  expect(result["src/components/card.tsx"]?.join("\n")).toContain(
    "export default function Card()",
  );

  expect(result["src/components/frame.tsx"]).toHaveLength(0);

  expect(result["src/components/parts.tsx"]).toHaveLength(0);
});

test("leaves a lone export that can't become a default function", () => {
  const result = lint("single-export-default", {
    "src/components/button.tsx":
      'import { forwardRef } from "react";\n\nexport interface ButtonProps {\n  tone: string;\n}\n\nexport const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(props, ref) {\n  return <button ref={ref} {...props} />;\n});\n',
    "src/components/context.tsx":
      'import { createContext } from "react";\n\nexport const Theme = createContext("light");\n',
    "src/components/size.tsx": "export enum Size {\n  Small,\n  Large,\n}\n",
    "src/components/props.tsx":
      "export type Props = { tone: string };\n\nexport interface More {\n  size: number;\n}\n",
    "src/components/local.tsx":
      'import { forwardRef } from "react";\n\nconst Field = forwardRef(function Field() {\n  return <input />;\n});\n\nexport { Field };\n',
    "src/components/again.tsx": 'export { Card } from "./card";\n',
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("still reports a lone arrow component or one exported by name", () => {
  const result = lint("single-export-default", {
    "src/components/arrow.tsx":
      "export interface ArrowProps {\n  tone: string;\n}\n\nexport const Arrow = ({ tone }: ArrowProps) => <div>{tone}</div>;\n",
    "src/components/named.tsx":
      "function Named() {\n  return <div />;\n}\n\nexport { Named };\n",
    "src/components/plain.tsx":
      "const Plain = () => <div />;\n\nexport default Plain;\n",
  });

  expect(result["src/components/arrow.tsx"]).toHaveLength(1);

  expect(result["src/components/named.tsx"]).toHaveLength(1);

  expect(result["src/components/plain.tsx"]).toHaveLength(1);
});

test("counts an enum or a namespace beside a component as another export", () => {
  const result = lint("single-export-default", {
    "src/components/card.tsx":
      "export enum Size {\n  Small,\n  Large,\n}\n\nexport function Card() {\n  return <div />;\n}\n",
    "src/components/constant.tsx":
      "export const enum Tone {\n  Light,\n}\n\nexport function Badge() {\n  return <div />;\n}\n",
    "src/components/panel.tsx":
      "export namespace Panel {\n  export const gap = 4;\n}\n\nexport function Frame() {\n  return <div />;\n}\n",
    "src/components/ambient.tsx":
      "export declare namespace Globals {\n  const gap: number;\n}\n\nexport declare enum Mode {\n  On,\n}\n\nexport function Shell() {\n  return <div />;\n}\n",
  });

  expect(result["src/components/card.tsx"]).toHaveLength(0);

  expect(result["src/components/constant.tsx"]).toHaveLength(0);

  expect(result["src/components/panel.tsx"]).toHaveLength(0);

  expect(result["src/components/ambient.tsx"]).toHaveLength(1);
});
