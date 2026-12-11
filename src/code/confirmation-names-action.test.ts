import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/confirmation-names-action";

const page = (body: string) =>
  `export default function Fixture({ actionLabel, open, remove }: Record<string, () => void>) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const ASKED =
  "names neither the action nor what it acts on, so it can't be answered without reading the rest. Ask about both, such as \"Delete 'Q3 report'?\".";

const unnamed = (label: string) =>
  `"${label}" doesn't say what the button does. Name the action and its object, such as "Delete project".`;

test("reports a bare are you sure and buttons that name no action", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<AlertDialog>",
        "  <AlertDialogContent>",
        "    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>",
        "    <AlertDialogFooter>",
        "      <AlertDialogCancel>No</AlertDialogCancel>",
        "      <AlertDialogAction onClick={remove}>Continue</AlertDialogAction>",
        "    </AlertDialogFooter>",
        "  </AlertDialogContent>",
        "</AlertDialog>",
        "<AlertDialog.Popup>",
        "  <AlertDialog.Title>Remove member</AlertDialog.Title>",
        "  <Button onClick={remove}>Yes</Button>",
        "  <AlertDialog.Close>OK</AlertDialog.Close>",
        "</AlertDialog.Popup>",
        "<AlertDialog onOpenChange={open} open>",
        "  <DialogContent>",
        "    <DialogClose>Okay</DialogClose>",
        "  </DialogContent>",
        "</AlertDialog>",
        '<ConfirmDialog onConfirm={remove} title="Are you sure?" />',
        "<Modal>",
        "  <h2>Are you sure?</h2>",
        "</Modal>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    `"Are you absolutely sure?" ${ASKED}`,
    '"No" on the cancel button answers a question instead of naming the action. Write "Cancel".',
    unnamed("Continue"),
    unnamed("Yes"),
    unnamed("OK"),
    unnamed("Okay"),
    `"Are you sure?" ${ASKED}`,
    `"Are you sure?" ${ASKED}`,
  ]);
});

test("leaves questions that name the action, labels that do, questions outside a dialog, other dialogs, triggers and buttons outside the dialog's content", () => {
  const result = lint(rule, {
    "src/app/actions.ts":
      'export function leave() {\n  if (!window.confirm("Are you sure?")) {\n    return;\n  }\n}\n',
    "src/app/page.tsx": page(
      [
        "<AlertDialog>",
        "  <AlertDialogTrigger asChild>",
        "    <Button>Continue</Button>",
        "  </AlertDialogTrigger>",
        "  <Button onClick={open}>Continue</Button>",
        "  <AlertDialogContent>",
        '    <AlertDialogDescription>Are you sure you want to delete "Q3 report"? This can’t be undone.</AlertDialogDescription>',
        "    <AlertDialogCancel>Don’t allow</AlertDialogCancel>",
        "    <AlertDialogAction>Allow</AlertDialogAction>",
        "    <AlertDialogAction>{actionLabel}</AlertDialogAction>",
        "  </AlertDialogContent>",
        "</AlertDialog>",
        "<AlertDialog.Root>",
        "  <AlertDialog.Trigger render={<Button />}>Continue</AlertDialog.Trigger>",
        "</AlertDialog.Root>",
        "<AlertDialog>",
        "  <Card>",
        "    <CardContent>",
        "      <p>Do you like the new editor?</p>",
        "      <Button>Yes</Button>",
        "      <AlertDialogTrigger asChild>",
        "        <Button>Delete</Button>",
        "      </AlertDialogTrigger>",
        "    </CardContent>",
        "  </Card>",
        "</AlertDialog>",
        "<p>Was this page helpful?</p>",
        '<button type="button">Yes</button>',
        '<button type="button">No</button>',
        "<Dialog>",
        "  <DialogFooter>",
        "    <Button>OK</Button>",
        "  </DialogFooter>",
        "</Dialog>",
        "<Bubble>Are you sure I can run this command?</Bubble>",
        '<div className="text-lg font-semibold">Are you absolutely sure?</div>',
      ].join("\n      "),
    ),
  });

  expect(result).toStrictEqual({
    "src/app/actions.ts": [],
    "src/app/page.tsx": [],
  });
});

test("reads the dialogs and labels it is given", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          "<ConfirmModal>",
          "  <ConfirmModalContent>",
          "    <Button>Go</Button>",
          "    <Button>OK</Button>",
          "  </ConfirmModalContent>",
          "</ConfirmModal>",
        ].join("\n      "),
      ),
    },
    { dialogs: ["ConfirmModal"], generic: ["Go"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([unnamed("Go")]);
});

test("writes Cancel for No on the cancel button", () => {
  expect(
    fixed(
      rule,
      page(
        [
          "<AlertDialogCancel>No</AlertDialogCancel>",
          "<AlertDialogCancel asChild>",
          "  <Button>no</Button>",
          "</AlertDialogCancel>",
          "<AlertDialogCancel>OK</AlertDialogCancel>",
        ].join("\n      "),
      ),
    ),
  ).toBe(
    page(
      [
        "<AlertDialogCancel>Cancel</AlertDialogCancel>",
        "<AlertDialogCancel asChild>",
        "  <Button>cancel</Button>",
        "</AlertDialogCancel>",
        "<AlertDialogCancel>OK</AlertDialogCancel>",
      ].join("\n      "),
    ),
  );
});
