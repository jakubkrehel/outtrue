import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/consistent-button-case";

const page = (...body: string[]) =>
  `export default function Fixture(props: { label: string; loading?: boolean }) {\n  return (\n    <section>\n      ${body.join("\n      ")}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

test("reports a title-case button in a file of sentence-case ones", () => {
  const result = lint(rule, {
    [path]: page(
      '<Button type="submit">Save changes</Button>',
      '<Button variant="outline">Edit Profile</Button>',
      "<AlertDialogCancel>Don&apos;t allow</AlertDialogCancel>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Edit Profile" is in title case, and the other buttons in this file, such as "Save changes", are in sentence case. Write "Edit profile".',
  ]);
});

test("reports a sentence-case button in a file of title-case ones", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>New Budget</Button>",
      "<Button>Add Expense</Button>",
      "<Button>Back to Budgets</Button>",
      "<Button>Create account</Button>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Create account" is in sentence case, and the other buttons in this file, such as "New Budget", are in title case. Write "Create Account".',
  ]);
});

test("reports the title-case side of a tie, since sentence case is the default", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>Delete All</Button>",
      "<SidebarMenuButton>New chat</SidebarMenuButton>",
      "<Button>Show Dialog</Button>",
      "<AlertDialogAction>Don&apos;t allow</AlertDialogAction>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Delete All" is in title case, and the other buttons in this file, such as "New chat", are in sentence case. Write "Delete all".',
    '"Show Dialog" is in title case, and the other buttons in this file, such as "New chat", are in sentence case. Write "Show dialog".',
  ]);
});

test("names the one button in the other case", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>Show Dialog</Button>",
      "<AlertDialogCancel>Don&apos;t allow</AlertDialogCancel>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Show Dialog" is in title case, and "Don\'t allow" on another button in this file is in sentence case. Write "Show dialog".',
  ]);
});

test("reads the particle of a phrasal verb", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>Sign In</Button>",
      "<Button>Sign up for free</Button>",
      "<Button>Log Out All</Button>",
      "<Button>Turn off notifications</Button>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Sign In" is in title case, and the other buttons in this file, such as "Sign up for free", are in sentence case. Write "Sign in".',
    '"Log Out All" is in title case, and the other buttons in this file, such as "Sign up for free", are in sentence case. Write "Log out all".',
  ]);
});

test("reads past icons, a spinner and one span, and through asChild", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button><PlusIcon /> Add Member</Button>",
      "<Button>{props.loading && <Spinner />}Save changes</Button>",
      '<Button><Trash2 className="size-4" /><span>Delete project</span></Button>',
      '<Button asChild><Link href="/login">Sign In</Link></Button>',
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Add Member" is in title case, and the other buttons in this file, such as "Save changes", are in sentence case. Write "Add member".',
    '"Sign In" is in title case, and the other buttons in this file, such as "Save changes", are in sentence case. Write "Sign in".',
  ]);
});

test("reports a button rendered through another button once", () => {
  const result = lint(rule, {
    [path]: page(
      "<AlertDialogAction asChild><Button>Delete Project</Button></AlertDialogAction>",
      "<Button>Save changes</Button>",
      "<Button>Keep editing</Button>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Delete Project" is in title case, and the other buttons in this file, such as "Save changes", are in sentence case. Write "Delete project".',
  ]);
});

test("keeps a capitalized word that follows an acronym, as in a product name", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>Deploy to VS Code Now</Button>",
      "<Button>Open in VS Code</Button>",
      "<Button>Discard changes</Button>",
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Deploy to VS Code Now" is in title case, and "Discard changes" on another button in this file is in sentence case. Write "Deploy to VS Code now".',
  ]);
});

test("leaves a combobox trigger and a label an element in it completes", () => {
  const files = {
    "src/app/combobox.tsx": page(
      '<Button variant="outline" role="combobox">Select Team</Button>',
      "<Button>Create team</Button>",
    ),
    "src/app/wordmark.tsx": page(
      "<Button>Sign in with <GoogleWordmark /></Button>",
      "<Button>Create Account</Button>",
      "<Button>View Profile</Button>",
    ),
    "src/app/count.tsx": page(
      "<Button>Delete <Count value={3} /> Items</Button>",
      "<Button>Save changes</Button>",
    ),
  };
  const result = lint(rule, files);

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("counts a label repeated on two buttons once", () => {
  const result = lint(rule, {
    [path]: page(
      '<Button variant="outline">Edit Profile</Button>',
      '<Button variant="outline">Edit Profile</Button>',
      '<Button variant="outline">Cancel</Button>',
      '<Button type="submit">Save changes</Button>',
    ),
  });

  expect(result[path]).toStrictEqual([
    '"Edit Profile" is in title case, and "Save changes" on another button in this file is in sentence case. Write "Edit profile".',
    '"Edit Profile" is in title case, and "Save changes" on another button in this file is in sentence case. Write "Edit profile".',
  ]);
});

test("leaves a file whose buttons share one case", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>New Budget</Button>",
      "<Button>Add Expense</Button>",
      "<Button>Back to Budgets</Button>",
      "<Button>Cancel</Button>",
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves labels it can't place in a case", () => {
  const result = lint(rule, {
    [path]: page(
      "<Button>Open Dialog</Button>",
      "<Button>Add to Apple Wallet</Button>",
      "<Button>Continue with Google</Button>",
      "<Button>Upgrade to Pro</Button>",
      "<Button>Copy CSS</Button>",
      "<Button>Open in GitHub</Button>",
      "<Button>Button Group</Button>",
      "<Button>Alert Dialog</Button>",
      "<Button>SAVE CHANGES</Button>",
      "<Button>{props.label} Settings</Button>",
      '<Button><span className="md:hidden">Dialog</span><span className="hidden md:inline">Alert Dialog</span></Button>',
      '<Button><XIcon /><span className="sr-only">Close Menu</span></Button>',
      "<Button><Kbd>K</Kbd> Open Menu</Button>",
      '<Button>{props.loading ? "Saving…" : "Save Changes"}</Button>',
      '<Link href="/docs">Read The Docs</Link>',
      '<Button variant="outline">Select a framework <ChevronDownIcon /></Button>',
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("pins the case for the whole project", () => {
  const sentence = lint(
    rule,
    {
      [path]: page("<Button>Edit Profile</Button>", "<Button>Sign In</Button>"),
    },
    { case: "sentence" },
  );
  const title = lint(
    rule,
    {
      [path]: page(
        "<Button>Save changes</Button>",
        "<Button>Account settings</Button>",
      ),
    },
    { case: "title" },
  );

  expect(sentence[path]).toStrictEqual([
    '"Edit Profile" is in title case, and this project writes buttons in sentence case. Write "Edit profile".',
    '"Sign In" is in title case, and this project writes buttons in sentence case. Write "Sign in".',
  ]);
  expect(title[path]).toStrictEqual([
    '"Save changes" is in sentence case, and this project writes buttons in title case. Write "Save Changes".',
    '"Account settings" is in sentence case, and this project writes buttons in title case. Write "Account Settings".',
  ]);
});

test("takes the button names and more interface words as options", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        "<Action>Save changes</Action>",
        "<Action>Open Ledger</Action>",
        "<Button>Edit Profile</Button>",
      ),
    },
    { buttons: "^Action$", words: ["Ledger"] },
  );

  expect(result[path]).toStrictEqual([
    '"Open Ledger" is in title case, and "Save changes" on another button in this file is in sentence case. Write "Open ledger".',
  ]);
});
