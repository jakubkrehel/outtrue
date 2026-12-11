import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a boolean prop that names a look", () => {
  const result = lint("no-boolean-variants", {
    "src/design-system/components/button.tsx":
      'interface Props {\n  disabled?: boolean;\n  isPrimary?: boolean;\n  large: boolean;\n  loading?: boolean;\n  size?: "sm" | "lg";\n}\n\nexport default function Fixture(props: Props) {\n  return <button disabled={props.disabled} />;\n}\n',
  });

  expect(result["src/design-system/components/button.tsx"]).toStrictEqual([
    'isPrimary is a boolean for one look, so two of them can be on at once. Make it a value of a variant prop: variant="primary".',
    'large is a boolean for one look, so two of them can be on at once. Make it a value of a size prop: size="large".',
  ]);
});

test("leaves components outside the design system alone", () => {
  const result = lint("no-boolean-variants", {
    "src/app/page.tsx":
      "interface Props {\n  large: boolean;\n}\n\nexport default function Fixture(props: Props) {\n  return <div>{String(props.large)}</div>;\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a type that is not the props of a component", () => {
  const result = lint("no-boolean-variants", {
    "src/design-system/components/table.tsx":
      "interface Density {\n  compact: boolean;\n}\n\nexport default function Table({ density }: { density: Density }) {\n  return <table data-compact={density.compact} />;\n}\n",
  });

  expect(result["src/design-system/components/table.tsx"]).toHaveLength(0);
});

test("leaves the first parameter of a function that is not a component", () => {
  const result = lint("no-boolean-variants", {
    "src/design-system/components/domains.ts":
      "export const handleDomainUpdates = async ({ primary }: { primary: boolean }) => {\n  return primary;\n};\n\nexport function useToggle({ large }: { large: boolean }) {\n  return large;\n}\n",
    "src/design-system/components/tag.tsx":
      "export default ({ danger }: { danger?: boolean }) => <span data-danger={danger} />;\n\nexport const Chip = memo(({ small }: { small: boolean }) => <span data-small={small} />);\n",
  });

  expect(result["src/design-system/components/domains.ts"]).toHaveLength(0);
  expect(result["src/design-system/components/tag.tsx"]).toStrictEqual([
    'danger is a boolean for one look, so two of them can be on at once. Make it a value of a variant prop: variant="danger".',
    'small is a boolean for one look, so two of them can be on at once. Make it a value of a size prop: size="small".',
  ]);
});
