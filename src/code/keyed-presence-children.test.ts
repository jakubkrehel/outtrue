import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/keyed-presence-children";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports branches with no key", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<AnimatePresence>{open ? <m.div /> : <FeedbackForm action={send} />}</AnimatePresence>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branch.",
    "<FeedbackForm> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branch.",
  ]);
});

test("reports branches with the same key", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence>{open ? <m.div key="panel" /> : <m.span key={"panel"} />}</AnimatePresence>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '<m.div> has key="panel" like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.',
    '<m.span> has key={"panel"} like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.',
  ]);
});

test("reads a chain of ternaries", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<AnimatePresence>{step === 1 ? <StepOne /> : step === 2 ? <StepTwo /> : <StepThree />}</AnimatePresence>",
        '<AnimatePresence>{step === 1 ? <StepOne key="one" /> : step === 2 && <StepTwo key="one" />}</AnimatePresence>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<StepOne> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branches.",
    "<StepTwo> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branches.",
    "<StepThree> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branches.",
    '<StepOne> has key="one" like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.',
    '<StepTwo> has key="one" like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.',
  ]);
});

test("leaves keyed branches and a single child", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence>{open ? <m.div key="a" /> : <m.div key="b" />}</AnimatePresence>',
        "<AnimatePresence>{open && <m.div />}</AnimatePresence>",
        "<div>{open ? <m.div /> : <m.span />}</div>",
        "<AnimatePresence>{open ? <m.div /> : null}</AnimatePresence>",
        "<AnimatePresence>{open ? <m.div {...a} /> : <m.div {...b} />}</AnimatePresence>",
        "<AnimatePresence>{open ? <m.div key={a} /> : <m.div key={b} />}</AnimatePresence>",
        "<AnimatePresence>{open ? <m.div /> : renderClosed()}</AnimatePresence>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a branch whose key already differs from the other branch", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence>{open ? <m.div /> : <m.span key="closed" />}</AnimatePresence>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads namespaced names, valueless attributes and an empty file", () => {
  const result = lint(rule, {
    "src/app/empty.tsx": "",
    "src/app/page.tsx": page(
      '<AnimatePresence>{open ? <svg:g key="a" /> : <m.div key="b" hidden />}</AnimatePresence>',
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("reads past a spread of the component's own props", () => {
  const result = lint(rule, {
    "src/app/button.tsx": [
      'import { forwardRef } from "react";',
      "",
      "export const SubscribeButton = forwardRef(({ className, ...props }, ref) => (",
      '  <AnimatePresence mode="wait">',
      "    {isSubscribed ? (",
      "      <motion.button ref={ref} {...props} exit={{ opacity: 0 }} />",
      "    ) : (",
      "      <motion.button ref={ref} {...props} exit={{ opacity: 0 }} />",
      "    )}",
      "  </AnimatePresence>",
      "));",
      "",
    ].join("\n"),
    "src/app/class.tsx": [
      'import { Component } from "react";',
      "",
      "export class Toggle extends Component {",
      "  render() {",
      '    return <AnimatePresence>{this.state.on ? <m.div {...this.props} key="on" /> : <m.div {...this.props} key="on" />}</AnimatePresence>;',
      "  }",
      "}",
      "",
    ].join("\n"),
    "src/app/page.tsx": page(
      "<AnimatePresence>{open ? <m.div {...props} /> : <m.div {...props} />}</AnimatePresence>",
    ),
  });

  expect(result["src/app/button.tsx"]).toStrictEqual([
    "<motion.button> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branch.",
    "<motion.button> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branch.",
  ]);
  expect(result["src/app/class.tsx"]).toStrictEqual([
    '<m.div> has key="on" like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.',
    '<m.div> has key="on" like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.',
  ]);
  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("leaves a spread that can carry a key", () => {
  const result = lint(rule, {
    "src/app/list.tsx": [
      "export function List({ items, on }) {",
      "  return items.map((item) => (",
      '    <AnimatePresence>{on ? <motion.div {...item} /> : <motion.div key="b" />}</AnimatePresence>',
      "  ));",
      "}",
      "",
      "export function Nested({ panel: { ...rest } }) {",
      "  return <AnimatePresence>{on ? <m.div {...rest} /> : <m.div {...rest} />}</AnimatePresence>;",
      "}",
      "",
      "export function Picked({ shown }) {",
      "  return <AnimatePresence>{on ? <m.div {...shown} /> : <m.div {...shown} />}</AnimatePresence>;",
      "}",
      "",
      "function render(props) {",
      "  return <AnimatePresence>{on ? <m.div {...props} /> : <m.div {...props} />}</AnimatePresence>;",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/list.tsx"]).toHaveLength(0);
});

test("reports a motion child that always renders inside AnimatePresence", () => {
  const result = lint(rule, {
    "src/app/card.tsx": [
      "export function Card({ dismissed }) {",
      "  if (dismissed) return null;",
      "  return (",
      "    <AnimatePresence>",
      "      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} />",
      "    </AnimatePresence>",
      "  );",
      "}",
      "",
    ].join("\n"),
    "src/app/copy.tsx": [
      "export function Copy({ copied, ...props }) {",
      "  return (",
      "    <AnimatePresence>",
      "      <motion.span key='label' {...props} exit={{ opacity: 0 }}>{copied ? 'Copied' : 'Copy'}</motion.span>",
      "    </AnimatePresence>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/card.tsx"]).toStrictEqual([
    "<motion.div> always renders inside <AnimatePresence>, so it never leaves and its exit never runs. Put the condition that removes it inside <AnimatePresence>, as in {visible && <motion.div>}, or give it a key that changes with what it shows.",
  ]);
  expect(result["src/app/copy.tsx"]).toStrictEqual([
    "<motion.span> always renders inside <AnimatePresence>, so it never leaves and its exit never runs. Put the condition that removes it inside <AnimatePresence>, as in {visible && <motion.span key='label'>}, or give it a key that changes with what it shows.",
  ]);
});

test("leaves motion children that can leave", () => {
  const cases = [
    "<AnimatePresence>{open && <motion.div key='panel' exit={{ opacity: 0 }} />}</AnimatePresence>",
    "<AnimatePresence propagate><motion.div exit={{ opacity: 0 }} /></AnimatePresence>",
    "<AnimatePresence mode='popLayout'><motion.div key={step} exit={{ opacity: 0 }} /></AnimatePresence>",
    "<AnimatePresence>{items.map((item) => <motion.li key={item.id} exit={{ opacity: 0 }} />)}</AnimatePresence>",
    "<AnimatePresence><motion.div animate={{ opacity: 1 }} /></AnimatePresence>",
    "<AnimatePresence {...presence}><motion.div exit={{ opacity: 0 }} /></AnimatePresence>",
    "<AnimatePresence><motion.div {...panel} exit={{ opacity: 0 }} /></AnimatePresence>",
    "<AnimatePresence><Panel exit={{ opacity: 0 }} /></AnimatePresence>",
    "<AnimatePresence><><motion.div exit={{ opacity: 0 }} /></></AnimatePresence>",
    "<div><motion.div exit={{ opacity: 0 }} /></div>",
  ];
  const result = lint(
    rule,
    Object.fromEntries(
      cases.map((body, index) => [`src/app/case-${index}.tsx`, page(body)]),
    ),
  );

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a child whose AnimatePresence another one in the file can replace", () => {
  const result = lint(rule, {
    "src/app/label.tsx": [
      "export function Label({ copied }) {",
      "  if (copied) {",
      "    return <AnimatePresence><motion.span key='copied' exit={{ opacity: 0 }}>Copied</motion.span></AnimatePresence>;",
      "  }",
      "  return <AnimatePresence><motion.span key='copy' exit={{ opacity: 0 }}>Copy</motion.span></AnimatePresence>;",
      "}",
      "",
      "const renderOn = () => <AnimatePresence><motion.i key='on' exit={{ opacity: 0 }} /></AnimatePresence>;",
      "",
      "export function Helper({ on }) {",
      "  return on ? renderOn() : <AnimatePresence><motion.i key='off' exit={{ opacity: 0 }} /></AnimatePresence>;",
      "}",
      "",
      "export function Swap({ on }) {",
      "  return on ? (",
      "    <AnimatePresence><motion.p key='on' exit={{ opacity: 0 }} /></AnimatePresence>",
      "  ) : (",
      "    <AnimatePresence><motion.p exit={{ opacity: 0 }} /></AnimatePresence>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/label.tsx"]).toHaveLength(0);
});

test("compares the decoded key under both linters", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<AnimatePresence>{open ? <m.div key="a&amp;b" /> : <m.span key={"a&b"} />}</AnimatePresence>',
    ),
  });
  expect(result["src/app/page.tsx"]).toHaveLength(2);
});
