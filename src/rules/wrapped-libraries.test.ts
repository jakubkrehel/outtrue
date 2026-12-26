import { expect, test } from "vitest";

import { lint, lintBare } from "./rule.test-utils.ts";

test("reports a wrapped library imported outside the design system", () => {
  const result = lint("wrapped-libraries", {
    "src/app/page.tsx":
      'import { Dialog } from "@base-ui/react/dialog";\nimport * as Tabs from "@radix-ui/react-tabs";\n\nexport default function Fixture() {\n  return <Dialog.Root><Tabs.Root /></Dialog.Root>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "@base-ui/react/dialog is a library the design system wraps",
  );
});

test("lets the design system import what it wraps", () => {
  const result = lint("wrapped-libraries", {
    "src/design-system/components/dialog.tsx":
      'import { Dialog } from "@base-ui/react/dialog";\n\nexport default function Fixture() {\n  return <Dialog.Root />;\n}\n',
  });

  expect(result["src/design-system/components/dialog.tsx"]).toHaveLength(0);
});

test("leaves type imports and other packages alone", () => {
  const result = lint("wrapped-libraries", {
    "src/app/page.tsx":
      'import type { Dialog } from "@base-ui/react/dialog";\nimport { motion } from "motion/react";\nimport { Palette } from "radix-ui-colors";\n\nexport type Props = Dialog.Root.Props;\n\nexport default function Fixture() {\n  return <motion.div><Palette /></motion.div>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the libraries option", () => {
  const result = lint(
    "wrapped-libraries",
    {
      "src/app/page.tsx":
        'import { Check } from "lucide-react";\n\nexport default function Fixture() {\n  return <Check />;\n}\n',
    },
    { libraries: ["lucide-react"] },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("tells type specifiers from value ones", () => {
  const result = lint("wrapped-libraries", {
    "src/app/types.tsx":
      'import { type Dialog } from "@base-ui/react/dialog";\n\nexport type Props = Dialog.Root.Props;\n',
    "src/app/mixed.tsx":
      'import { Dialog, type DialogRootProps } from "@base-ui/react/dialog";\n\nexport type Props = DialogRootProps;\n\nexport const Root = Dialog.Root;\n',
    "src/app/effect.tsx": 'import "@base-ui/react/dialog";\n',
  });

  expect(result["src/app/types.tsx"]).toHaveLength(0);

  expect(result["src/app/mixed.tsx"]).toHaveLength(1);

  expect(result["src/app/effect.tsx"]).toHaveLength(1);
});

test("leaves the icons and colors published under @radix-ui", () => {
  const files = {
    "src/app/page.tsx":
      'import { gray } from "@radix-ui/colors";\nimport { CheckIcon } from "@radix-ui/react-icons";\n\nexport default function Fixture() {\n  return <CheckIcon color={gray.gray12} />;\n}\n',
  };

  expect(lint("wrapped-libraries", files)["src/app/page.tsx"]).toHaveLength(0);

  expect(
    lint("wrapped-libraries", files, {
      libraries: ["@radix-ui/", "@radix-ui/react-icons"],
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "@radix-ui/react-icons is a library the design system wraps. Import the primitive from src/design-system, or add one there.",
  ]);
});

test("reports every import from a utility package listed by name", () => {
  const result = lint(
    "wrapped-libraries",
    {
      "src/app/page.tsx":
        'import { gray } from "@radix-ui/colors";\nimport { Slot } from "@radix-ui/react-slot";\nimport { useRender } from "@base-ui/react/use-render";\n\nexport const parts = [gray, Slot, useRender];\n',
    },
    {
      libraries: [
        "@radix-ui/",
        "@radix-ui/colors",
        "@radix-ui/react-slot",
        "@base-ui/react",
      ],
    },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "@radix-ui/colors is a library the design system wraps. Import the primitive from src/design-system, or add one there.",
    "@radix-ui/react-slot is a library the design system wraps. Import the primitive from src/design-system, or add one there.",
  ]);
});

test("leaves a config file", () => {
  const result = lint("wrapped-libraries", {
    "oxlint.config.mts":
      'import { Dialog } from "@base-ui/react/dialog";\n\nexport const parts = Object.keys(Dialog);\n',
  });

  expect(result["oxlint.config.mts"]).toHaveLength(0);
});

test("leaves tests and stories", () => {
  const result = lint("wrapped-libraries", {
    "src/components/billing/checkout.test.tsx":
      'import { TooltipProvider } from "@radix-ui/react-tooltip";\n\nexport const Wrapper = TooltipProvider;\n',
    "src/stories/dialog.stories.tsx":
      'import { Dialog } from "@base-ui/react/dialog";\n\nexport default { component: Dialog.Root };\n',
  });

  expect(result["src/components/billing/checkout.test.tsx"]).toHaveLength(0);

  expect(result["src/stories/dialog.stories.tsx"]).toHaveLength(0);
});

test("leaves the hooks and utilities a library ships beside its components", () => {
  const result = lint("wrapped-libraries", {
    "src/components/billing/render.tsx":
      'import { mergeProps } from "@base-ui/react/merge-props";\nimport { useRender } from "@base-ui/react/use-render";\nimport { DirectionProvider } from "@base-ui/react/direction-provider";\n\nexport const parts = [mergeProps, useRender, DirectionProvider];\n',
    "src/components/billing/slot.tsx":
      'import * as SlotPrimitive from "@radix-ui/react-slot";\nimport { useControllableState } from "@radix-ui/react-use-controllable-state";\nimport { Slot } from "radix-ui";\n\nexport const parts = [SlotPrimitive, useControllableState, Slot];\n',
    "src/components/billing/locale.tsx":
      'import { DIRECTORY_DRAG_TYPE, I18nProvider, useFilter, useLocale } from "react-aria-components";\n\nexport const parts = [DIRECTORY_DRAG_TYPE, I18nProvider, useFilter, useLocale];\n',
    "src/components/billing/ark.tsx":
      'import { ClientOnly } from "@ark-ui/react/client-only";\nimport { EnvironmentProvider } from "@ark-ui/react/environment";\nimport { FocusTrap } from "@ark-ui/react/focus-trap";\nimport { Format, FormatByte, FormatNumber, FormatRelativeTime, FormatTime } from "@ark-ui/react/format";\nimport { LocaleProvider } from "@ark-ui/react/locale";\nimport { Presence, PresenceProvider } from "@ark-ui/react/presence";\n\nexport const parts = [ClientOnly, EnvironmentProvider, FocusTrap, Format, FormatByte, FormatNumber, FormatRelativeTime, FormatTime, LocaleProvider, Presence, PresenceProvider];\n',
    "src/components/billing/trigger.tsx":
      'import { Focusable, Pressable, type Selection } from "react-aria-components";\n\nexport const parts = [Focusable, Pressable];\n\nexport type Picked = Selection;\n',
    "src/components/billing/menu.tsx":
      'import { Dialog as DialogPrimitive, Slot } from "radix-ui";\nimport { Autocomplete, useFilter } from "react-aria-components";\nimport { Dialog, Presence } from "@ark-ui/react";\n\nexport const parts = [DialogPrimitive, Slot, Autocomplete, useFilter, Dialog, Presence];\n',
  });

  expect(result["src/components/billing/render.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/slot.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/locale.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/trigger.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/ark.tsx"]).toHaveLength(0);

  expect(result["src/components/billing/menu.tsx"]).toStrictEqual([
    "radix-ui is a library the design system wraps. Import the primitive from src/design-system, or add one there.",
    "react-aria-components is a library the design system wraps. Import the primitive from src/design-system, or add one there.",
    "@ark-ui/react is a library the design system wraps. Import the primitive from src/design-system, or add one there.",
  ]);
});

test("stays quiet when the primitives folder does not exist", () => {
  const dialog =
    'import { Dialog } from "@base-ui/react/dialog";\n\nexport const Root = Dialog.Root;\n';

  expect(
    lintBare("wrapped-libraries", {
      files: { "src/components/billing/plan.tsx": dialog },
    })["src/components/billing/plan.tsx"]?.filter((message) =>
      message.includes("the design system wraps"),
    ),
  ).toHaveLength(0);

  expect(
    lintBare("wrapped-libraries", {
      files: {
        "src/components/billing/plan.tsx": dialog,
        "src/components/ui/dialog.tsx": dialog,
      },
      settings: { primitives: "src/components/ui" },
    })["src/components/billing/plan.tsx"],
  ).toStrictEqual([
    "@base-ui/react/dialog is a library the design system wraps. Import the primitive from src/components/ui, or add one there.",
  ]);
});
