import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/placeholder-shows-example";

const page = (body: string) =>
  `export default function Fixture(props: { hint?: string; kind?: string; visible?: boolean }) {\n  return (\n    <form>\n      ${body}\n    </form>\n  );\n}\n`;

const path = "src/app/page.tsx";

const example = (placeholder: string, value: string) =>
  `placeholder="${placeholder}" is an instruction that disappears as soon as someone types. Show an example of the value instead, such as placeholder="${value}", and label the field if the placeholder was its only name.`;

const password = (placeholder: string) =>
  `placeholder="${placeholder}" is an instruction that disappears as soon as someone types, and a password has no example to show. Remove the placeholder, and label the field if the placeholder was its only name.`;

const format = (placeholder: string) =>
  `placeholder="${placeholder}" is an instruction that disappears as soon as someone types. Show an example of the value in the format the field accepts instead, and label the field if the placeholder was its only name.`;

test("reports an instruction in place of an example, with one taken from the field", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Input type="email" placeholder="Enter your email" />',
        '<Input type="url" placeholder="Enter your URL" />',
        '<input type="tel" placeholder="Please enter your phone number" />',
        '<Input id="username" placeholder="Enter your username" />',
        '<Input placeholder="Enter your name" />',
        '<ColorInput label="Hex Value" placeholder="Enter a hex color" />',
        '<DemoInput placeholder="Enter code" type="text" />',
        '<Input type="number" placeholder="Enter amount" />',
        '<Field.Input placeholder="Provide your work email" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    example("Enter your email", "name@example.com"),
    example("Enter your URL", "https://example.com"),
    example("Please enter your phone number", "+1 555 0100"),
    example("Enter your username", "janedoe"),
    example("Enter your name", "Jane Doe"),
    example("Enter a hex color", "#3B82F6"),
    example("Enter code", "000000"),
    example("Enter amount", "0.00"),
    example("Provide your work email", "name@example.com"),
  ]);
});

test("asks for the field's format when it can't name an example", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Input placeholder="Enter API key" />',
        '<Input placeholder="Enter promo code" />',
        '<Input placeholder="Type another direction…" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    format("Enter API key"),
    format("Enter promo code"),
    format("Type another direction…"),
  ]);
});

test("asks to remove the placeholder of a password", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<input type="password" placeholder="Enter your password" />',
        '<Input type={props.visible ? "text" : "password"} placeholder="Enter password" />',
        '<PasswordInput placeholder="Type your passphrase" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    password("Enter your password"),
    password("Enter password"),
    password("Type your passphrase"),
  ]);
});

test("leaves an example, a search, an invitation that names no value and a verb used as a noun", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Input type="email" placeholder="name@example.com" />',
        '<Input placeholder="e.g. Coffee" />',
        '<Input type="search" placeholder="Enter a search term" />',
        '<Input placeholder="Type to search…" />',
        '<Input placeholder="Type here" />',
        '<Input placeholder="Type something here..." />',
        '<Input placeholder="Enter text" />',
        '<Input placeholder="Type to see the caret" />',
        '<Input placeholder="Type / for commands" />',
        '<Input placeholder="Write a comment…" />',
        '<Input placeholder="Enter your message" />',
        '<Input placeholder="Type" />',
        '<Input placeholder="Type of event" />',
        '<Input placeholder="Write-in candidate" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves fields that are not plain text inputs, or sit inside a combobox or search field", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<CommandInput placeholder="Type a command or search..." />',
        '<PromptInput placeholder="Write a message…" />',
        '<ComboboxInput placeholder="Enter a city" />',
        '<Input role="combobox" placeholder="Enter a city" />',
        '<ComboBox><Label>City</Label><div><Input placeholder="Enter a city" /></div></ComboBox>',
        '<SearchField><Input placeholder="Enter a city" /></SearchField>',
        '<Textarea placeholder="Enter a description" />',
        '<textarea placeholder="Enter a description" />',
        '<SelectValue placeholder="Select a framework" />',
        '<Input type="date" placeholder="Enter a date" />',
        '<Input type={props.kind} placeholder="Enter a value" />',
        "<input placeholder={props.hint} />",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("takes the input names and the names it leaves as options", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        [
          '<Field.Control type="email" placeholder="Enter your email" />',
          '<Input type="email" placeholder="Enter your email" />',
          '<TagInput placeholder="Enter a tag" />',
        ].join("\n      "),
      ),
    },
    { exclude: "^Input$", inputs: String.raw`^(?:Field\.Control|\w*Input)$` },
  );

  expect(result[path]).toStrictEqual([
    example("Enter your email", "name@example.com"),
    format("Enter a tag"),
  ]);
});
