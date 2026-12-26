import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/reveal-on-focus";

const path = "src/app/page.tsx";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; error?: string; hasFocus?: boolean; isFocused?: boolean; items: string[]; open?: boolean }) {\n  return (\n    <section className="group">\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a control that only hover shows", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" className="absolute opacity-0 transition-opacity group-hover:opacity-100" aria-label="Remove" />',
        '<a href="/docs" className="opacity-0 hover:opacity-100">Docs</a>',
        '<Button className="sm:opacity-0 sm:group-hover:opacity-100">Edit</Button>',
        '<SidebarMenuButton className="opacity-0 group-data-[collapsible=icon]:group-hover/logo:opacity-100" />',
        '<input type="checkbox" className="opacity-0 peer-hover:opacity-70" />',
        '<div role="button" tabIndex={0} className="opacity-0 group-hover:opacity-100!" />',
        '<motion.a href="/" className="opacity-0 hover:opacity-100">Home</motion.a>',
        '<Menu.Trigger className="opacity-0 group-hover:opacity-100" />',
        '<CheckboxPrimitive.Root className="opacity-0 group-hover:opacity-100" />',
        '<ButtonBase className="opacity-0 group-hover:opacity-100" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <a> stays at opacity-0 until hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <Button> stays at sm:opacity-0 until sm:group-hover:opacity-100, so Tab can land on it while it can't be seen. Add sm:focus-visible:opacity-100.",
    "This <SidebarMenuButton> stays at opacity-0 until group-data-[collapsible=icon]:group-hover/logo:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <input> stays at opacity-0 until peer-hover:opacity-70, so Tab can land on it while it can't be seen. Add focus-visible:opacity-70.",
    "This <div> stays at opacity-0 until group-hover:opacity-100!, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100!.",
    "This <motion.a> stays at opacity-0 until hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <Menu.Trigger> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <CheckboxPrimitive.Root> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <ButtonBase> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
  ]);
});

test("reports a wrapper that hides a control inside it", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex gap-3 opacity-0 group-hover:opacity-100">',
        "  <span>Saved</span>",
        "  <Button>Edit</Button>",
        "</div>",
        '<td className="opacity-0 group-hover:opacity-100">',
        '  {props.open && <a href="/">Open</a>}',
        "</td>",
        '<ul className="opacity-0 group-hover:opacity-100">',
        "  {props.items.map((item) => (",
        "    <li key={item}>",
        '      <button type="button">{item}</button>',
        "    </li>",
        "  ))}",
        "</ul>",
        '<div className="opacity-0 group-hover:opacity-100">',
        "  <Tooltip>",
        "    <TooltipTrigger asChild>",
        '      <button type="button">Info</button>',
        "    </TooltipTrigger>",
        "    <TooltipContent>More about this</TooltipContent>",
        "  </Tooltip>",
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <Button> inside it while it can't be seen. Add focus-within:opacity-100.",
    "This <td> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <a> inside it while it can't be seen. Add focus-within:opacity-100.",
    "This <ul> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <button> inside it while it can't be seen. Add focus-within:opacity-100.",
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <TooltipTrigger> inside it while it can't be seen. Add focus-within:opacity-100.",
  ]);
});

test("names every class hover changes to bring the control into view", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className={cn("h-0 overflow-hidden opacity-0", "sm:group-hover:h-7 sm:group-hover:opacity-100")}>',
        '  <Link href="/">Read more</Link>',
        "</div>",
        '<div className="absolute bottom-0 translate-y-10 opacity-0 group-hover:translate-y-0 group-hover:bg-white group-hover:opacity-100">',
        '  <a href="/">Learn more</a>',
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "This <div> stays at opacity-0 until sm:group-hover:opacity-100, so Tab can land on the <Link> inside it while it can't be seen. Add focus-within:h-7 focus-within:opacity-100.",
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <a> inside it while it can't be seen. Add focus-within:translate-y-0 focus-within:opacity-100.",
  ]);
});

test("reports a control hidden at one size or in one branch", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="pointer-events-none hidden opacity-0 group-hover:opacity-100 lg:flex">',
        '  <a href="/">Open</a>',
        "</div>",
        '<button type="button" className="opacity-0 max-sm:opacity-100 sm:group-hover:opacity-100">Dismiss all</button>',
        '<button type="button" className={cn("absolute", props.error && "opacity-0 group-hover:opacity-100")}>Show</button>',
        '<div className={cn("absolute", props.open ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>',
        "  <Button>Alt</Button>",
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <a> inside it while it can't be seen. Add focus-within:opacity-100.",
    "This <button> stays at opacity-0 until sm:group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <Button> inside it while it can't be seen. Add focus-within:opacity-100.",
  ]);
});

test("pairs a hide with a reveal written in another argument or branch", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" className={cn("absolute opacity-0", props.open ? "opacity-100" : "group-hover:opacity-100")} />',
        '<button type="button" className={`absolute opacity-0 ${props.open ? "" : "group-hover:opacity-100"}`} />',
        '<button type="button" className={cn("group-hover:opacity-100", { "opacity-0": props.open })} />',
        '<button type="button" className={cn(props.open ? "opacity-0" : "opacity-50", "group-hover:opacity-100")} />',
        '<button type="button" className={"opacity-0 group-hover:opacity-100" as const} />',
        '<button type="button" className={cn("opacity-0" satisfies string, props.open! && "group-hover:opacity-100")} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual(
    Array.from(
      { length: 6 },
      () =>
        "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    ),
  );
});

test("keeps a device variant on the hide in the fix", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" className="hover-hover:opacity-0 hover-hover:group-hover:opacity-100" />',
        '<button type="button" className="[@media(hover:hover)]:opacity-0 group-hover/focus-card:opacity-100" />',
        '<button type="button" className="md:dark:opacity-0 md:group-hover:opacity-100" />',
        '<div className="scale-0 opacity-0 pointer-fine:group-hover:scale-100 pointer-fine:group-hover:opacity-100"><a href="/">Open</a></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "This <button> stays at hover-hover:opacity-0 until hover-hover:group-hover:opacity-100, so Tab can land on it while it can't be seen. Add hover-hover:focus-visible:opacity-100.",
    "This <button> stays at [@media(hover:hover)]:opacity-0 until group-hover/focus-card:opacity-100, so Tab can land on it while it can't be seen. Add [@media(hover:hover)]:focus-visible:opacity-100.",
    "This <button> stays at md:dark:opacity-0 until md:group-hover:opacity-100, so Tab can land on it while it can't be seen. Add md:dark:focus-visible:opacity-100.",
    "This <div> stays at opacity-0 until pointer-fine:group-hover:opacity-100, so Tab can land on the <a> inside it while it can't be seen. Add focus-within:scale-100 focus-within:opacity-100.",
  ]);
});

test("reports a control under an element that is hidden only sometimes", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className={cn(props.open && "invisible")}>',
        '  <div className="opacity-0 group-hover:opacity-100"><a href="/">More</a></div>',
        "</div>",
        '<div className="hidden md:block">',
        '  <button type="button" className="opacity-0 group-hover:opacity-100" />',
        "</div>",
        '<main tabIndex={-1} className="focus:outline-none">',
        '  <button type="button" className="opacity-0 group-hover:opacity-100" />',
        "</main>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on the <a> inside it while it can't be seen. Add focus-within:opacity-100.",
    "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
  ]);
});

test("leaves a control that focus, an open state or a peer shows", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="#intro" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100">#</a>',
        '<button type="button" className="opacity-0 group-hover:opacity-100 focus:opacity-100" />',
        '<button type="button" className="opacity-0 group-hover/picker:opacity-100 group-focus-within/picker:opacity-100" />',
        '<div className="opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100"><Button>Play</Button></div>',
        '<div className="opacity-0 group-hover:opacity-100 has-[:focus-visible]:opacity-100"><Button>Play</Button></div>',
        '<div className="opacity-0 hover:opacity-100 focus-within:opacity-100"><Button>Play</Button></div>',
        '<div className="opacity-0 hover:opacity-100 [&:focus-within]:opacity-100"><Button>Play</Button></div>',
        '<button type="button" className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100" />',
        '<button type="button" className="opacity-0 group-hover:opacity-100 aria-expanded:opacity-100" />',
        '<button type="button" role="tab" className="opacity-0 group-hover:opacity-100 aria-selected:opacity-100" />',
        '<Checkbox className="opacity-0 group-hover:opacity-100 data-checked:opacity-100" />',
        '<button type="button" className="opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100" />',
        '<input type="checkbox" className="peer opacity-0 hover:opacity-100" /><span className="peer-focus-visible:ring-2" />',
        '<button type="button" className="peer/action opacity-0 group-hover:opacity-100" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a control the keyboard can't reach", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" disabled className="opacity-0 group-hover:opacity-100" />',
        '<Button disabled className="opacity-0 group-hover:opacity-100" />',
        '<button type="button" tabIndex={-1} className="opacity-0 group-hover:opacity-100" />',
        '<button type="button" tabIndex={props.open ? 0 : -1} className="opacity-0 group-hover:opacity-100" />',
        '<button type="button" inert className="opacity-0 group-hover:opacity-100" />',
        '<button type="button" className="invisible opacity-0 group-hover:visible group-hover:opacity-100" />',
        '<div className="hidden opacity-0 group-hover:flex group-hover:opacity-100"><Button>Edit</Button></div>',
        '<input type="hidden" className="opacity-0 group-hover:opacity-100" />',
        '<a className="opacity-0 group-hover:opacity-100">Anchor</a>',
        '<div className="opacity-0 group-hover:opacity-100"><span>Saved</span><Icon /></div>',
        '<div className="opacity-0 group-hover:opacity-100"><button type="button" disabled>Edit</button></div>',
        '<div className="opacity-0 group-hover:opacity-100"><div hidden><Button>Edit</Button></div></div>',
        '<div className="opacity-0 group-hover:opacity-100"><Popover><PopoverContent><Button>Save</Button></PopoverContent></Popover></div>',
        '<div className="opacity-0 group-hover:opacity-100"><Tooltip content={<a href="/">Docs</a>}><span>Info</span></Tooltip></div>',
        '<div className="opacity-0 group-hover:opacity-100"><TooltipTrigger asChild><span>Info</span></TooltipTrigger></div>',
        '<div className="opacity-0 group-hover:opacity-100"><ContextMenuTrigger>Row</ContextMenuTrigger></div>',
        '<div className="opacity-0 group-hover:opacity-100"><Switch.Thumb /></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reads a link component by its destination and leaves an icon named like a control", () => {
  const file = "src/app/row.tsx";
  const result = lint(rule, {
    [file]: [
      'import { ExternalLink, FormInput } from "lucide-react";',
      'import { IconToggle } from "central-icons";',
      'import { IconCheckbox } from "@tabler/icons-react";',
      'import { Icons } from "@/components/icons";',
      "",
      "export function Row({ url }: { url: string }) {",
      "  return (",
      '    <div className="group">',
      '      <a href={url}>Visit<ExternalLink className="size-3 opacity-0 group-hover:opacity-100" /></a>',
      '      <Link className="size-4 opacity-0 group-hover:opacity-100" />',
      '      <FormInput className="size-4 opacity-0 group-hover:opacity-100" />',
      '      <IconToggle className="size-4 opacity-0 group-hover:opacity-100" />',
      '      <IconCheckbox className="size-4 opacity-0 group-hover:opacity-100" />',
      '      <Icons.externalLink className="size-4 opacity-0 group-hover:opacity-100" />',
      '      <div className="opacity-0 group-hover:opacity-100"><ExternalLink className="size-4" /></div>',
      '      <HoverCardPrimitive.Trigger className="opacity-0 group-hover:opacity-100" />',
      '      <ContextMenuPrimitive.Trigger className="opacity-0 group-hover:opacity-100" />',
      '      <NavLink to="/settings" className="opacity-0 group-hover:opacity-100">Settings</NavLink>',
      '      <Link href={url} className="opacity-0 group-hover:opacity-100">Open</Link>',
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result[file]).toStrictEqual([
    "This <NavLink> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
    "This <Link> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
  ]);
});

test("leaves focus that another framework's handler or a portal takes", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" onFocusIn={() => {}} class="opacity-0 group-hover:opacity-100" />',
        '<button type="button" on:focus={() => {}} class="opacity-0 group-hover:opacity-100" />',
        '<button type="button" onFocus$={() => {}} class="opacity-0 group-hover:opacity-100" />',
        '<div onFocusChange={() => {}}><button type="button" className="opacity-0 group-hover:opacity-100" /></div>',
        '<div className="opacity-0 group-hover:opacity-100">{props.open && createPortal(<button type="button">Close</button>, document.body)}</div>',
        '<div className="opacity-0 group-hover:opacity-100">{props.open && ReactDOM.createPortal(<a href="/">Docs</a>, document.body)}</div>',
        '<button type="button" className={cn("opacity-0 group-hover:opacity-100", props.isFocused && "opacity-100")} />',
        '<div className={cn("opacity-0 group-hover:opacity-100", { "opacity-100": props.hasFocus })}><a href="/">Docs</a></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("shows a focusable wrapper whenever focus is inside it", () => {
  const code = page(
    '<div tabIndex={0} className="opacity-0 group-hover:opacity-100"><button type="button">Edit</button></div>',
  );

  expect(lint(rule, { [path]: code })[path]).toStrictEqual([
    "This <div> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-within:opacity-100.",
  ]);
  expect(fixed(rule, code)).toContain(
    'className="opacity-0 group-hover:opacity-100 focus-within:opacity-100"',
  );
});

test("leaves classes it can't see and a hide it can't place", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" className={cn("opacity-0 group-hover:opacity-100", props.className)} />',
        '<button type="button" {...props} className="opacity-0 group-hover:opacity-100" />',
        '<div className="opacity-0 group-hover:opacity-100"><button type="button" {...props} /></div>',
        '<button type="button" className="group-data-[collapsed]:opacity-0 group-hover:opacity-100" />',
        '<button type="button" className="data-[state=closed]:opacity-0 hover:opacity-100" />',
        '<button type="button" className={props.open ? "opacity-0" : "group-hover:opacity-100"} />',
        '<button type="button" className="opacity-100 group-hover:opacity-0" />',
        '<button type="button" className="opacity-50 group-hover:opacity-100" />',
        '<Card className="opacity-0 group-hover:opacity-100"><Button>Edit</Button></Card>',
        '<Icon className="opacity-0 group-hover:opacity-100" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a reveal that script, a style or an element above handles", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button type="button" onFocus={() => {}} className="opacity-0 group-hover:opacity-100" />',
        '<div onFocus={() => {}}><button type="button" className="opacity-0 group-hover:opacity-100" /></div>',
        '<div className="opacity-0 group-hover:opacity-100"><Button onFocus={() => {}}>Edit</Button></div>',
        '<motion.button whileFocus={{ opacity: 1 }} className="opacity-0 group-hover:opacity-100" />',
        '<motion.button animate={{ opacity: 1 }} className="opacity-0 group-hover:opacity-100" />',
        '<button type="button" style={{ opacity: 1 }} className="opacity-0 group-hover:opacity-100" />',
        '<div className="group focus-within:ring-2"><button type="button" className="opacity-0 group-hover:opacity-100" /></div>',
        '<div className={cn("group has-[:focus-visible]:bg-muted", props.className)}><button type="button" className="opacity-0 group-hover:opacity-100" /></div>',
        '<div className="hidden"><button type="button" className="opacity-0 group-hover:opacity-100" /></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a condition that reads focus", () => {
  const result = lint(rule, {
    "src/app/actions.tsx": [
      "export function Actions({ hasFocus, isFocused }: { hasFocus: boolean; isFocused: boolean }) {",
      "  return (",
      "    <>",
      '      <button type="button" className={cn(isFocused ? "opacity-100" : "opacity-0 group-hover:opacity-100")} />',
      '      <button type="button" className={cn("opacity-0", !hasFocus && "group-hover:opacity-100")} />',
      '      <button type="button" className={cn({ "opacity-0 group-hover:opacity-100": !isFocused })} />',
      "    </>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/actions.tsx"]).toHaveLength(0);
});

test("reads the class functions from the option", () => {
  const code = page(
    '<button type="button" className={tw("opacity-0 group-hover:opacity-100")} />',
  );

  expect(lint(rule, { [path]: code })[path]).toHaveLength(0);
  expect(
    lint(rule, { [path]: code }, { functions: ["tw"] })[path],
  ).toStrictEqual([
    "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
  ]);
});

test("adds the focus classes beside the hover ones", () => {
  expect(
    fixed(
      rule,
      page(
        '<button type="button" className="absolute opacity-0 group-hover:opacity-100 sm:p-2" />',
      ),
    ),
  ).toContain(
    'className="absolute opacity-0 group-hover:opacity-100 focus-visible:opacity-100 sm:p-2"',
  );
  expect(
    fixed(
      rule,
      page(
        [
          '<div className={cn("h-0 opacity-0", "group-hover:h-7 group-hover:opacity-100")}>',
          '  <a href="/">Read more</a>',
          "</div>",
        ].join("\n      "),
      ),
    ),
  ).toContain(
    'cn("h-0 opacity-0", "group-hover:h-7 group-hover:opacity-100 focus-within:h-7 focus-within:opacity-100")',
  );
});

test("leaves a module constant to be fixed by hand", () => {
  const code = `const actions = "opacity-0 group-hover:opacity-100";\n\nexport function Remove() {\n  return <button type="button" className={actions} />;\n}\n`;

  expect(lint(rule, { [path]: code })[path]).toStrictEqual([
    "This <button> stays at opacity-0 until group-hover:opacity-100, so Tab can land on it while it can't be seen. Add focus-visible:opacity-100.",
  ]);
  expect(fixed(rule, code)).toBe(code);
});

test("respects keyboard reachability and nested configured classes", () => {
  const hidden = 'class="opacity-0 hover:opacity-100"';
  const code = page(`
    <button tabindex={-1} ${hidden}>Skip</button>
    <button tabindex="-1" ${hidden}>Skip</button>
    <input type="hidden" tabIndex={0} ${hidden} />
    <div className={cx(cx("hidden"))}><button ${hidden}>Skip</button></div>
    <button disabled={null} ${hidden}>Save</button>
    <button className={cx(cx("opacity-0 hover:opacity-100"))}>Open</button>
  `);
  expect(fixed(rule, code, { functions: ["cx"] })).toBe(
    code
      .replace(
        'hover:opacity-100">Save',
        'hover:opacity-100 focus-visible:opacity-100">Save',
      )
      .replace(
        'hover:opacity-100"))',
        'hover:opacity-100 focus-visible:opacity-100"))',
      ),
  );
});
