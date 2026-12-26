import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-dangling-label";

const page = (body: string, before = "") =>
  `${before}export default function Fixture(props: { id?: string; on?: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const noId = (label: string, target: string, field: string) =>
  `${label} points at nothing, since the ${field} beside it has no id, so the label doesn't name it and clicking the label does nothing. Add id="${target}" to the ${field}.`;

test("reports a label whose field has no id", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<div>",
        '  <label htmlFor="name" className="flex items-center"><h2>Application name</h2><InfoTooltip content="Shown on the consent screen" /></label>',
        '  <div className="relative mt-2"><input required placeholder="My App" /></div>',
        "</div>",
        '<div><label htmlFor="newsletter">Send me updates</label><input type="checkbox" checked={props.on} /></div>',
        '<div><label htmlFor="email">Email</label><input name="email" type="email" /></div>',
        '<div><label htmlFor="terms"><input type="checkbox" /> I agree</label></div>',
        '<div><Label htmlFor="bio">Bio</Label><Textarea placeholder="A few words" /></div>',
        '<div><label for="query">Search</label><input /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    noId('<label htmlFor="name">', "name", "<input>"),
    noId('<label htmlFor="newsletter">', "newsletter", "<input>"),
    noId('<label htmlFor="email">', "email", "<input>"),
    noId('<label htmlFor="terms">', "terms", "<input>"),
    noId('<Label htmlFor="bio">', "bio", "<Textarea>"),
    noId('<label for="query">', "query", "<input>"),
  ]);
});

test("names the id the field has and every field it may name", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Field><FieldLabel htmlFor="radius-x" className="sr-only">Radius X</FieldLabel><Input id="radius" placeholder="0" /></Field>',
        "<Field>",
        '  <Label htmlFor="amount">Amount</Label>',
        "  <ButtonGroup>",
        "    <Select><SelectTrigger><SelectValue /></SelectTrigger></Select>",
        '    <Input placeholder="Enter amount to send" />',
        "  </ButtonGroup>",
        "</Field>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '<FieldLabel htmlFor="radius-x"> points at nothing, since the <Input> beside it has id="radius", so the label doesn\'t name it and clicking the label does nothing. Give the <Input> id="radius-x", or point htmlFor at "radius".',
    '<Label htmlFor="amount"> points at nothing, since no <Select>, <SelectTrigger> or <Input> beside it has id="amount", so the label names none of them and clicking it does nothing. Add id="amount" to the field it is for.',
  ]);
});

test("pairs a label with the field no other label takes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<form>",
        '  <label htmlFor="first">First name</label>',
        '  <input id="first" />',
        '  <label htmlFor="last">Last name</label>',
        "  <input />",
        "</form>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    noId('<label htmlFor="last">', "last", "<input>"),
  ]);
});

test("adds the id when one field with no id is beside the label", () => {
  const code = page(
    [
      "<div>",
      '  <label htmlFor="name">Name <InfoTooltip content="Shown on the consent screen" /></label>',
      '  <div className="mt-2"><input placeholder="My App" /></div>',
      "</div>",
      '<div><label htmlFor="terms"><input type="checkbox" /> I agree</label></div>',
    ].join("\n      "),
  );

  expect(fixed(rule, code)).toBe(
    page(
      [
        "<div>",
        '  <label htmlFor="name">Name <InfoTooltip content="Shown on the consent screen" /></label>',
        '  <div className="mt-2"><input id="name" placeholder="My App" /></div>',
        "</div>",
        '<div><label htmlFor="terms"><input id="terms" type="checkbox" /> I agree</label></div>',
      ].join("\n      "),
    ),
  );
});

test("leaves the id to write when a component, a list, a shared target or an entity is involved", () => {
  const code = page(
    [
      '<div><Label htmlFor="bio">Bio</Label><Textarea placeholder="A few words" /></div>',
      '<div><label htmlFor="q">Search</label><SearchBar /><input placeholder="Filter" /></div>',
      '<div><label htmlFor="tag">Tags</label>{["a", "b"].map((tag) => <input key={tag} defaultValue={tag} />)}</div>',
      '<div><label htmlFor="slug">Slug</label><input /></div>',
      '<div><label htmlFor="slug">Description</label><textarea /></div>',
      '<div><label htmlFor="r&amp;d">R&amp;D</label><input /></div>',
    ].join("\n      "),
  );

  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toHaveLength(6);
  expect(fixed(rule, code)).toBe(code);
});

test("leaves a label whose target exists or may render elsewhere", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div><Label htmlFor="email">Email</Label><Input id="email" type="email" /></div>',
        "<div><Label htmlFor={props.id}>Email</Label><Input id={props.id} /></div>",
        '<div><Label htmlFor="phone">Phone</Label><PhoneField /></div>',
        '<header><label htmlFor="q">Search</label><Input placeholder="Filter" /></header>',
        '<input id="q" />',
        '<div><Label htmlFor="code">Code</Label><Input id={CODE} /></div>',
        '<div><Label htmlFor="country">Country</Label><CountrySelect inputId="country" /><Input placeholder="Region" /></div>',
        '<div><Label htmlFor="city">City</Label><Input placeholder="City" /></div>',
        '<div><Label htmlFor="name">Name</Label><Input name="name" /></div>',
        '<div><Label htmlFor="zip">Zip</Label><Input id={`zip`} /></div>',
      ].join("\n      "),
      'const CODE = "code";\nconst places = [{ id: "city" }];\n\n',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a label it can't pair with a field", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div><Label htmlFor="password">Password</Label><input type="password" {...props} /></div>',
        '<div><Label htmlFor="secret">Secret</Label><Input id={props.id} /></div>',
        '<div><Label {...props} htmlFor="handle">Handle</Label><Input /></div>',
        '<div><label htmlFor="token">Token</label><input type="hidden" /></div>',
        '<div><label htmlFor="search">Search</label><SearchBox /><select aria-label="Sort" /></div>',
        '<div><label htmlFor="date">Date</label><DatePicker /><label htmlFor="note">Note</label><input id="note" /></div>',
        '<div><label htmlFor="color">Color</label><ColorPicker /><label>Remember <input type="checkbox" /></label></div>',
        '<label>Email <input type="email" /></label>',
        "<FormItem><FormLabel>Email</FormLabel><FormControl><Input /></FormControl></FormItem>",
        '<div><label htmlFor="">Empty</label><input /></div>',
        '<FieldSet><FieldLabel htmlFor="plan">Plan</FieldLabel><RadioGroup defaultValue="pro" /></FieldSet>',
        '<div><Label htmlFor="volume">Volume</Label><Slider defaultValue={[50]} /></div>',
      ].join("\n      "),
    ),
    "src/app/alone.tsx": [
      "export function Alone() {",
      '  return <label htmlFor="alone">Alone</label>;',
      "}",
      "",
      'export function Field({ id = "nickname" }: { id?: string }) {',
      "  return <input id={id} />;",
      "}",
      "",
      "export function Form() {",
      '  return <div><Label htmlFor="nickname">Nickname</Label><Input placeholder="Nick" /></div>;',
      "}",
      "",
    ].join("\n"),
  });

  expect(result).toStrictEqual({
    "src/app/alone.tsx": [],
    "src/app/page.tsx": [],
  });
});

test("leaves a label beside a component that may render its field", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div><Label htmlFor="country">Country</Label><CountryCombobox /><Input placeholder="Search" /></div>',
        '<div><Label htmlFor="date">Date</Label><DatePicker /><Input id="time" type="time" /></div>',
        '<div><Label htmlFor="phone">Phone</Label><div className="flex"><Combobox.Input /><input placeholder="Extension" /></div></div>',
        '<form><label htmlFor="q">Search</label><SearchBar /><input type="submit" value="Go" /></form>',
        '<div><label htmlFor="query">Search</label><SearchField><Input placeholder="Search" /></SearchField><FieldError /></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    noId('<label htmlFor="query">', "query", "<Input>"),
  ]);
});

test("reads the labels and fields options", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": page(
        [
          '<Field.Root><Field.Label htmlFor="email">Email</Field.Label><Field.Control /></Field.Root>',
          '<div><Label htmlFor="name">Name</Label><Input /></div>',
        ].join("\n      "),
      ),
    },
    { fields: ["Field.Control"], labels: ["Field.Label"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    noId('<Field.Label htmlFor="email">', "email", "<Field.Control>"),
  ]);
});

test("never guesses a field id from an unrelated binding with the same name", () => {
  const code =
    'const id = "unrelated";\nexport function Fixture({id}) { return <div><label htmlFor="account">Account</label><input id={id} /></div>; }\n';
  expect(lint(rule, { "src/page.tsx": code })["src/page.tsx"]).toStrictEqual(
    [],
  );
});

test("does not give a repeated field the same static id in every row", () => {
  const code = page(
    '{["a", "b"].map(key => <div key={key}><label htmlFor="name">Name</label><input /></div>)}',
  );
  expect(lint(rule, { "src/page.tsx": code })["src/page.tsx"]?.[0]).toContain(
    "Give each <input> a unique id",
  );
  expect(fixed(rule, code)).toBe(code);
});

test("reports both labels without guessing which id to add to their only field", () => {
  const code = page(
    '<div><label htmlFor="one">One</label><label htmlFor="two">Two</label><input /></div>',
  );
  expect(lint(rule, { "src/page.tsx": code })["src/page.tsx"]).toHaveLength(2);
  expect(fixed(rule, code)).toBe(code);
});
