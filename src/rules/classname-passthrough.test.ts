import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports className that never reaches an element", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/card.tsx":
      "export default function Card({\n  className,\n  label,\n}: {\n  className?: string;\n  label: string;\n}) {\n  return <div>{label}</div>;\n}\n",
    "src/design-system/components/frame.tsx":
      "export default function Frame({ className }: { className?: string }) {\n  return <div className={className} />;\n}\n",
  });

  expect(result["src/design-system/components/card.tsx"]).toHaveLength(1);

  expect(result["src/design-system/components/card.tsx"]?.join("\n")).toContain(
    "className is taken from the props and never reaches an element",
  );

  expect(result["src/design-system/components/frame.tsx"]).toHaveLength(0);
});

test("follows className under the name it was destructured to", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/frame.tsx":
      'export function Frame({\n  className: rootClassName,\n  ...props\n}: {\n  className?: string;\n}) {\n  return <div {...props} className={rootClassName} />;\n}\n\nexport function Panel({\n  className: panelClassName = "",\n}: {\n  className?: string;\n}) {\n  return <div className={["panel", panelClassName].join(" ")} />;\n}\n\nexport function Dropped({\n  className: unused,\n  label,\n}: {\n  className?: string;\n  label: string;\n}) {\n  return <div>{label}</div>;\n}\n',
  });

  expect(result["src/design-system/components/frame.tsx"]).toHaveLength(1);
});

test("follows className forwarded through a destructuring default", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/frame.tsx":
      "export default function Frame({\n  className,\n  slots,\n}: {\n  className?: string;\n  slots: { rootClassName?: string };\n}) {\n  const { rootClassName = className } = slots;\n  return <div className={rootClassName} />;\n}\n",
  });

  expect(result["src/design-system/components/frame.tsx"]).toHaveLength(0);
});

test("reports a class prop that never reaches an element", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/badge.tsx":
      'import { component$, Slot } from "@builder.io/qwik";\n\nexport const Badge = component$(({ class: classes }: { class?: string }) => (\n  <span class={classes}>\n    <Slot />\n  </span>\n));\n',
    "src/design-system/components/card.tsx":
      'import { component$, Slot } from "@builder.io/qwik";\n\nexport const Card = component$(({ class: classes }: { class?: string }) => (\n  <div>\n    <Slot />\n  </div>\n));\n',
    "src/design-system/components/frame.tsx":
      "export function Frame({\n  class: classes,\n  className,\n}: {\n  class?: string;\n  className?: string;\n}) {\n  return <div className={className} />;\n}\n",
  });

  expect(result).toStrictEqual({
    "src/design-system/components/badge.tsx": [],
    "src/design-system/components/card.tsx": [
      "class is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.",
    ],
    "src/design-system/components/frame.tsx": [
      "class is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.",
    ],
  });
});

test("accepts className read before it is destructured away", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/button.tsx":
      'export function Button(props: { className?: string }) {\n  const classes = cn("btn", props.className);\n  const { className: _omit, ...rest } = props;\n  return <button {...rest} className={classes} />;\n}\n',
  });

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([]);
});

test("accepts className that still reaches an element in the props it came from", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/card.tsx":
      "export function Card({ className }: { className?: string }) {\n  return <div {...useCard()} />;\n}\n",
    "src/design-system/components/input.tsx":
      "export function Input(props: { className?: string }) {\n  const { className, ...rest } = props;\n  return <input {...rest} />;\n}\n",
    "src/design-system/components/textarea.tsx":
      "export function Textarea(props: { className?: string; grow?: boolean }) {\n  const { className, grow } = props;\n  return <textarea data-grow={grow} {...props} />;\n}\n",
  });

  expect(result).toStrictEqual({
    "src/design-system/components/card.tsx": [
      "className is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.",
    ],
    "src/design-system/components/input.tsx": [
      "className is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.",
    ],
    "src/design-system/components/textarea.tsx": [],
  });
});

test("follows props through a type assertion and this.props", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/card.tsx":
      'import { Component } from "react";\n\nexport function Card(props: { className?: string }) {\n  const { className } = props as { className?: string };\n  return <div {...props} />;\n}\n\nexport function Panel(props?: { className?: string }) {\n  const { className } = props!;\n  return <section {...(props as object)} />;\n}\n\nexport class Frame extends Component<{ className?: string }> {\n  render() {\n    const { className } = this.props;\n    return <div {...this.props} />;\n  }\n}\n',
  });

  expect(result["src/design-system/components/card.tsx"]).toStrictEqual([]);
});

test("accepts props passed along through a call or an object spread", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/components/card.tsx":
      'export function Card(props: { className?: string; open?: boolean }) {\n  const { className, open } = props;\n  return <div data-open={open} {...omit(props, "open")} />;\n}\n\nexport function Panel(props: { className?: string; id: string }) {\n  const { className } = props;\n  return <section {...{ ...props, role: "region" }} />;\n}\n\nexport function Dropped(props: { className?: string }) {\n  const { className, ...rest } = props;\n  return <div {...omit(rest, "id")} />;\n}\n',
  });

  expect(result["src/design-system/components/card.tsx"]).toStrictEqual([
    "className is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.",
  ]);
});

test("leaves a function that renders no element", () => {
  const result = lint("classname-passthrough", {
    "src/design-system/lib/props.ts":
      "export function withoutClassName<Props extends { className?: string }>({\n  className,\n  ...rest\n}: Props) {\n  return rest;\n}\n",
  });

  expect(result["src/design-system/lib/props.ts"]).toStrictEqual([]);
});

test("accepts a computed literal read from the original props", () => {
  const file = "src/design-system/components/card.tsx";
  expect(
    lint("classname-passthrough", {
      [file]:
        'function Card(props){const {className,...rest}=props; return <div {...rest} className={props["className"]}/>;}',
    })[file],
  ).toStrictEqual([]);
});
