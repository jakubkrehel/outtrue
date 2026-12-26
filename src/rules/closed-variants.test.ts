import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports an open variant prop", () => {
  const result = lint("closed-variants", {
    "src/design-system/components/badge.tsx":
      'interface BadgeProps {\n  size?: "sm" | "md";\n  variant?: string;\n}\n\nexport default function Badge({ size, variant }: BadgeProps) {\n  return <span data-size={size} data-variant={variant} />;\n}\n',
  });

  expect(result["src/design-system/components/badge.tsx"]).toStrictEqual([
    'variant accepts any string, so nothing says which values exist. List the allowed values as a union, such as "primary" | "secondary".',
  ]);
});

test("reads the primitives folder from the shared setting", () => {
  const result = lint(
    "closed-variants",
    {
      "src/components/ui/button.tsx":
        "interface Props {\n  variant?: string;\n}\nexport default function Fixture(_props: Props) {\n  return null;\n}\n",
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/components/ui/button.tsx"]).toHaveLength(1);
});

test("leaves a type that is not the props of a component", () => {
  const result = lint("closed-variants", {
    "src/design-system/components/chart.tsx":
      "interface Point {\n  size: number;\n}\n\ntype Column = { variant: string };\n\ninterface ChartProps {\n  points: { size: number }[];\n}\n\nexport default function Chart(_props: ChartProps) {\n  const point: Point | Column | null = null;\n  return <svg data-point={point} />;\n}\n",
  });

  expect(result["src/design-system/components/chart.tsx"]).toHaveLength(0);
});

test("reports props typed in the parameter or joined to another type", () => {
  const result = lint("closed-variants", {
    "src/design-system/components/badge.tsx":
      'type TagProps = React.ComponentProps<"span"> & { variant?: string };\n\nexport function Tag(props: TagProps) {\n  return <span {...props} />;\n}\n\nexport function Badge({ size }: { size: string }) {\n  return <span data-size={size} />;\n}\n',
  });

  expect(result["src/design-system/components/badge.tsx"]).toStrictEqual([
    'variant accepts any string, so nothing says which values exist. List the allowed values as a union, such as "primary" | "secondary".',
    'size accepts any string, so nothing says which values exist. List the allowed values as a union, such as "sm" | "md" | "lg".',
  ]);
});

test("reads an open string inside a union", () => {
  const result = lint("closed-variants", {
    "src/design-system/components/badge.tsx":
      'interface BadgeProps {\n  size?: "sm" | "lg" | (string & {});\n  variant?: string | null;\n}\n\nexport default function Badge({ size, variant }: BadgeProps) {\n  return <span data-size={size} data-variant={variant} />;\n}\n',
  });

  expect(result["src/design-system/components/badge.tsx"]).toStrictEqual([
    'size accepts any string, so nothing says which values exist. List the allowed values as a union, such as "sm" | "md" | "lg".',
    'variant accepts any string, so nothing says which values exist. List the allowed values as a union, such as "primary" | "secondary".',
  ]);
});

test("leaves a size that takes a number, which is a measurement", () => {
  const result = lint("closed-variants", {
    "src/design-system/components/icons/spinner.tsx":
      "export function Spinner({ size = 16 }: { size?: number }) {\n  return <svg height={size} width={size} />;\n}\n",
    "src/design-system/components/avatar.tsx":
      'interface AvatarProps {\n  size?: number | ("sm" | "lg" | (string & {}));\n}\n\nexport default function Avatar({ size }: AvatarProps) {\n  return <span data-size={size} />;\n}\n',
    "src/design-system/components/ring.tsx":
      "interface RingProps {\n  size?: number | string;\n}\n\nexport default function Ring({ size }: RingProps) {\n  return <span style={{ height: size, width: size }} />;\n}\n",
  });

  expect(result).toStrictEqual({
    "src/design-system/components/avatar.tsx": [],
    "src/design-system/components/icons/spinner.tsx": [],
    "src/design-system/components/ring.tsx": [],
  });
});

test("leaves the first parameter of a function that is not a component", () => {
  const result = lint("closed-variants", {
    "src/design-system/components/styles.ts":
      "export function variantClasses({ variant }: { variant: string }) {\n  return `button-${variant}`;\n}\n\nexport const useSize = ({ size }: { size?: string }) => size;\n",
  });

  expect(result["src/design-system/components/styles.ts"]).toHaveLength(0);
});

test("leaves strings intersected with a literal union or a brand", () => {
  const file = "src/design-system/components/badge.tsx";
  expect(
    lint("closed-variants", {
      [file]:
        'interface BadgeProps { variant?: string & ("primary" | "secondary"); size: string & {brand: "Size"} } export function Badge(props:BadgeProps){return <span/>;}',
    })[file],
  ).toStrictEqual([]);
});
