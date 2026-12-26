import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-sticky-hover";

const component = (lines: string[], imports?: string) =>
  [
    'import { useCallback, useEffect, useState } from "react";',
    'import { m } from "motion/react";',
    ...(imports === undefined ? [] : [imports]),
    "",
    "export default function Fixture(props: Record<string, any>) {",
    ...lines.map((line) => `  ${line}`),
    "}",
    "",
  ].join("\n");

const message = (
  state: string,
  setter: string,
  enter = "onMouseEnter",
  leave = "onMouseLeave",
) =>
  `${enter} also fires on a tap, and ${leave} waits for a tap somewhere else, so ${state} stays true after a tap on a touch screen. Use onPointerEnter and onPointerLeave, and call ${setter}(true) only when event.pointerType !== "touch".`;

test("reports a hover state set by mouse handlers and drawn by the element", () => {
  const result = lint(rule, {
    "src/card.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      '    className={isHovered ? "bg-gray-100" : "bg-white"}',
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  />",
      ");",
    ]),
    "src/wrapped.tsx": component([
      "const [lit, setLit] = useState(false);",
      "return (",
      "  <div",
      '    className={(lit ? "ring" : "")}',
      "    onMouseEnter={() => (setLit(true))}",
      "    onMouseLeave={() => (setLit(false))}",
      "  />",
      ");",
    ]),
    "src/stack.tsx": component([
      "const [hover, setHover] = useState(false);",
      "return (",
      "  <button",
      "    onClick={() => props.expand()}",
      "    onMouseOver={() => {",
      "      setHover(true);",
      "    }}",
      "    onMouseOut={() => {",
      "      setHover(false);",
      "    }}",
      '    type="button"',
      "  >",
      '    <m.div animate={hover ? "hover" : "rest"}>',
      "      <props.Image />",
      "    </m.div>",
      "  </button>",
      ");",
    ]),
  });

  expect(result).toStrictEqual({
    "src/card.tsx": [message("isHovered", "setIsHovered")],
    "src/wrapped.tsx": [message("lit", "setLit")],
    "src/stack.tsx": [
      message("hover", "setHover", "onMouseOver", "onMouseOut"),
    ],
  });
});

test("reads handlers declared in the component and React.useState", () => {
  const result = lint(rule, {
    "src/named.tsx": component([
      "const [open, setOpen] = useState(false);",
      "const show = useCallback(() => setOpen(true), []);",
      "function hide() {",
      "  setOpen(false);",
      "}",
      "return (",
      "  <figure onMouseEnter={show} onMouseLeave={hide}>",
      "    {open && <figcaption>{props.caption}</figcaption>}",
      "  </figure>",
      ");",
    ]),
    "src/react.tsx": [
      'import * as React from "react";',
      "",
      "export function Lens(props: { children: React.ReactNode }) {",
      "  const [isHovering, setIsHovering] = React.useState<boolean>(false);",
      '  const lens = <div className="absolute inset-0 scale-150">{props.children}</div>;',
      "  return (",
      "    <div",
      "      onMouseEnter={() => setIsHovering(true)}",
      "      onMouseLeave={() => setIsHovering(false)}",
      "    >",
      "      {props.children}",
      "      {isHovering && lens}",
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result).toStrictEqual({
    "src/named.tsx": [message("open", "setOpen")],
    "src/react.tsx": [message("isHovering", "setIsHovering")],
  });
});

test("reports a state handed to a component or read through another value", () => {
  const result = lint(rule, {
    "src/usage.tsx": [
      'import { forwardRef, useState } from "react";',
      'import NumberFlow from "@number-flow/react";',
      'import { Button } from "./button";',
      "",
      "const UsageRow = forwardRef<HTMLDivElement, { limit: number; showNextPlan: boolean }>(",
      "  ({ limit, showNextPlan }, ref) => (",
      "    <div ref={ref}>",
      '      <span className={showNextPlan ? "text-neutral-400" : "text-neutral-600"}>',
      "        <NumberFlow value={limit} />",
      "      </span>",
      "    </div>",
      "  ),",
      ");",
      "",
      "export function Usage(props: { limit: number; upgrade: () => void }) {",
      "  const [hovered, setHovered] = useState(false);",
      "  return (",
      "    <>",
      "      <UsageRow limit={props.limit} showNextPlan={hovered} />",
      "      <Button",
      "        onClick={() => props.upgrade()}",
      "        onMouseEnter={() => {",
      "          setHovered(true);",
      "        }}",
      "        onMouseLeave={() => {",
      "          setHovered(false);",
      "        }}",
      '        text="Upgrade plan"',
      "      />",
      "    </>",
      "  );",
      "}",
      "",
    ].join("\n"),
    "src/lifted.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "const lifted = isHovered && !props.pressed;",
      "return (",
      "  <div",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      '    style={{ transform: lifted ? "translateY(-2px)" : undefined }}',
      "  />",
      ");",
    ]),
  });

  expect(result).toStrictEqual({
    "src/usage.tsx": [message("hovered", "setHovered")],
    "src/lifted.tsx": [message("isHovered", "setIsHovered")],
  });
});

test("reports a state that restyles part of a control that is always there", () => {
  const result = lint(rule, {
    "src/row.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "const line = (",
      '  <button onClick={props.filter} type="button">',
      '    <span className={isHovered ? "opacity-0" : "opacity-100"}>{props.icon}</span>',
      "  </button>",
      ");",
      "return (",
      "  <div",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  >",
      "    {line}",
      "  </div>",
      ");",
    ]),
  });

  expect(result["src/row.tsx"]).toStrictEqual([
    message("isHovered", "setIsHovered"),
  ]);
});

test("reports a control that draws its own hover state", () => {
  const result = lint(rule, {
    "src/button.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <button",
      '    className={isHovered ? "bg-blue-600" : "bg-blue-500"}',
      "    onClick={props.save}",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      '    type="button"',
      "  >",
      "    Save",
      "  </button>",
      ");",
    ]),
    "src/item.tsx": component([
      "const [active, setActive] = useState(false);",
      "return (",
      '  <li className={active ? "bg-gray-50" : ""}>',
      "    <a href={props.href} onMouseEnter={() => setActive(true)} onMouseLeave={() => setActive(false)}>",
      "      {props.label}",
      "    </a>",
      "  </li>",
      ");",
    ]),
  });

  expect(result).toStrictEqual({
    "src/button.tsx": [message("isHovered", "setIsHovered")],
    "src/item.tsx": [message("active", "setActive")],
  });
});

test("leaves pointer handlers, which end on the lift of a finger", () => {
  const result = lint(rule, {
    "src/card.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      '    className={isHovered ? "bg-gray-100" : "bg-white"}',
      "    onPointerEnter={() => setIsHovered(true)}",
      "    onPointerLeave={() => setIsHovered(false)}",
      "  />",
      ");",
    ]),
  });

  expect(result["src/card.tsx"]).toHaveLength(0);
});

test("leaves a handler with a condition and a file that checks for hover", () => {
  const result = lint(rule, {
    "src/guarded.tsx": component([
      "const [a, setA] = useState(false);",
      "const [b, setB] = useState(false);",
      "const [c, setC] = useState(false);",
      "const [d, setD] = useState(false);",
      "return (",
      "  <>",
      '    <div className={a ? "ring" : ""} onMouseEnter={() => { if (props.enabled) setA(true); }} onMouseLeave={() => setA(false)} />',
      '    <div className={b ? "ring" : ""} onMouseEnter={() => props.enabled && setB(true)} onMouseLeave={() => setB(false)} />',
      '    <div className={c ? "ring" : ""} onMouseEnter={() => { if (props.locked) return; setC(true); }} onMouseLeave={() => setC(false)} />',
      '    <div className={d ? "ring" : ""} onMouseEnter={props.enabled ? () => setD(true) : undefined} onMouseLeave={() => setD(false)} />',
      "  </>",
      ");",
    ]),
    "src/media.tsx": [
      'import { useState } from "react";',
      'import { useMediaQuery } from "./use-media-query";',
      "",
      "export function Card() {",
      '  const canHover = useMediaQuery("(hover: hover)");',
      "  const [isHovered, setIsHovered] = useState(false);",
      "  return (",
      "    <div",
      '      className={isHovered && canHover ? "ring" : ""}',
      "      onMouseEnter={() => setIsHovered(true)}",
      "      onMouseLeave={() => setIsHovered(false)}",
      "    />",
      "  );",
      "}",
      "",
    ].join("\n"),
    "src/listened.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "useEffect(() => {",
      "  const reset = () => setIsHovered(false);",
      '  window.addEventListener("touchend", reset);',
      '  return () => window.removeEventListener("touchend", reset);',
      "}, []);",
      "return (",
      "  <div",
      '    className={isHovered ? "ring" : ""}',
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  />",
      ");",
    ]),
    "src/matched.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      '    className={isHovered ? "ring" : ""}',
      "    onMouseEnter={() => {",
      "      const wide = window.matchMedia(props.query).matches;",
      "      setIsHovered(true);",
      "      props.track(wide);",
      "    }}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  />",
      ");",
    ]),
  });

  expect(result).toStrictEqual({
    "src/guarded.tsx": [],
    "src/listened.tsx": [],
    "src/matched.tsx": [],
    "src/media.tsx": [],
  });
});

test("leaves a state the element also sets on focus, click or touch", () => {
  const result = lint(rule, {
    "src/focus.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      '    className={isHovered ? "ring" : ""}',
      "    onBlur={() => setIsHovered(false)}",
      "    onFocus={() => setIsHovered(true)}",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "    tabIndex={0}",
      "  />",
      ");",
    ]),
    "src/click.tsx": component([
      "const [hover, setHover] = useState(false);",
      "const toggle = () => setHover((on) => !on);",
      "return (",
      "  <>",
      '    <div className={hover ? "ring" : ""} onClick={() => setHover(false)} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} />',
      '    <div className={hover ? "ring" : ""} onClick={toggle} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} />',
      "  </>",
      ");",
    ]),
    "src/touch.tsx": component([
      "const [hover, setHover] = useState(false);",
      'return <div className={hover ? "ring" : ""} onTouchMove={() => setHover(false)} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} />;',
    ]),
  });

  expect(result).toStrictEqual({
    "src/click.tsx": [],
    "src/focus.tsx": [],
    "src/touch.tsx": [],
  });
});

test("leaves a file that handles touch with JSX handlers or Tailwind's pointer variants", () => {
  const result = lint(rule, {
    "src/prevented.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      '    className={isHovered ? "ring" : ""}',
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "    onTouchEnd={(event) => event.preventDefault()}",
      "  />",
      ");",
    ]),
    "src/fine.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      '    className={isHovered ? "hidden ring pointer-fine:block" : "hidden pointer-fine:block"}',
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  />",
      ");",
    ]),
  });

  expect(result).toStrictEqual({ "src/fine.tsx": [], "src/prevented.tsx": [] });
});

test("leaves setters that are not a true and false pair on one element", () => {
  const result = lint(rule, {
    "src/index.tsx": component([
      "const [hovered, setHovered] = useState<number | null>(null);",
      "const [open, setOpen] = useState(false);",
      "const [shown, setShown] = useState(false);",
      "return (",
      "  <ul>",
      "    {props.items.map((item: string, index: number) => (",
      "      <li",
      '        className={hovered === index ? "bg-gray-100" : ""}',
      "        key={item}",
      "        onMouseEnter={() => setHovered(index)}",
      "        onMouseLeave={() => setHovered(null)}",
      "      >",
      "        {item}",
      "      </li>",
      "    ))}",
      '    <li className={open ? "ring" : ""} onMouseEnter={() => setOpen(true)} onMouseLeave={() => props.close()} />',
      '    <li className={shown ? "ring" : ""} onMouseEnter={() => setShown(true)} />',
      "  </ul>",
      ");",
    ]),
  });

  expect(result["src/index.tsx"]).toHaveLength(0);
});

test("leaves a setter that is not local state, or state nothing draws", () => {
  const result = lint(rule, {
    "src/prop.tsx": [
      "export function Row(props: { hovered: boolean; setHovered: (on: boolean) => void }) {",
      "  return (",
      "    <div",
      '      className={props.hovered ? "ring" : ""}',
      "      onMouseEnter={() => props.setHovered(true)}",
      "      onMouseLeave={() => props.setHovered(false)}",
      "    />",
      "  );",
      "}",
      "",
      "export function Item({ setHovered }: { setHovered: (on: boolean) => void }) {",
      "  return <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} />;",
      "}",
      "",
    ].join("\n"),
    "src/unread.tsx": component([
      "const [, setHovered] = useState(false);",
      "const [filterHovered, setFilterHovered] = useState(false);",
      "const [resetKey, setResetKey] = useState(0);",
      "const [prefetching, setPrefetching] = useState(false);",
      "return (",
      "  <>",
      "    <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} />",
      '    <button onMouseEnter={() => { setFilterHovered(true); setResetKey((key) => key + 1); }} onMouseLeave={() => setFilterHovered(false)} type="button" />',
      "    <props.Tooltip disabled={filterHovered} key={resetKey} />",
      '    <props.Link aria-current={prefetching ? "true" : undefined} href="/next" onMouseEnter={() => setPrefetching(true)} onMouseLeave={() => setPrefetching(false)} prefetch={prefetching ? null : false} />',
      "  </>",
      ");",
    ]),
  });

  expect(result).toStrictEqual({ "src/prop.tsx": [], "src/unread.tsx": [] });
});

test("leaves a hover state that reveals controls, the only way to them on touch", () => {
  const result = lint(rule, {
    "src/mounted.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  >",
      '    <img alt="" className={isHovered ? "brightness-90" : ""} src={props.src} />',
      '    {isHovered && <button type="button">Delete</button>}',
      "  </div>",
      ");",
    ]),
    "src/animated.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "const [hasFocusVisible, setHasFocusVisible] = useState(false);",
      "const isRevealed = isHovered || hasFocusVisible;",
      "return (",
      "  <div",
      "    onBlur={() => setHasFocusVisible(false)}",
      '    onFocus={(event) => setHasFocusVisible(event.target.matches(":focus-visible"))}',
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  >",
      '    <div className={isHovered ? "shadow-lg" : "shadow"} />',
      "    <m.button",
      "      animate={isRevealed ? { opacity: 1 } : { opacity: 0 }}",
      '      className={isRevealed ? "" : "pointer-events-none"}',
      '      type="button"',
      "    />",
      "  </div>",
      ");",
    ]),
    "src/wrapped.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  >",
      '    <div className={isHovered ? "opacity-100" : "opacity-0"}>',
      '      <a href="/open">Open</a>',
      "    </div>",
      '    <div className={isHovered ? "underline" : ""}>{props.title}</div>',
      "  </div>",
      ");",
    ]),
    "src/chosen.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "const actions = isHovered ? <props.CardActions /> : null;",
      "return (",
      "  <section",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "  >",
      '    <h2 className={isHovered ? "underline" : ""}>{props.title}</h2>',
      "    {actions}",
      "  </section>",
      ");",
    ]),
    "src/self.tsx": component([
      "const [isHovered, setIsHovered] = useState(false);",
      "return (",
      "  <div",
      "    onMouseEnter={() => setIsHovered(true)}",
      "    onMouseLeave={() => setIsHovered(false)}",
      "    style={{ opacity: isHovered ? 1 : 0 }}",
      "  >",
      '    <span className={isHovered ? "font-medium" : ""}>{props.label}</span>',
      '    <button type="button">Download</button>',
      "  </div>",
      ");",
    ]),
  });

  expect(result).toStrictEqual({
    "src/animated.tsx": [],
    "src/chosen.tsx": [],
    "src/mounted.tsx": [],
    "src/self.tsx": [],
    "src/wrapped.tsx": [],
  });
});

test("leaves a state handed to a component that may hold controls", () => {
  const result = lint(rule, {
    "src/flyout.tsx": component(
      [
        "const [open, setOpen] = useState(false);",
        "return (",
        "  <li onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>",
        '    <span className={open ? "underline" : ""}>Products</span>',
        "    <Flyout items={props.items} open={open} />",
        "  </li>",
        ");",
      ],
      'import { Flyout } from "./flyout";',
    ),
    "src/hover-card.tsx": component(
      [
        "const [hovered, setHovered] = useState(false);",
        "return (",
        "  <span onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>",
        '    <span className={hovered ? "underline" : ""}>{props.name}</span>',
        "    {hovered && <UserCard user={props.user} />}",
        "  </span>",
        ");",
      ],
      'import { UserCard } from "./user-card";',
    ),
    "src/uploader.tsx": component(
      [
        "const [hovered, setHovered] = useState(false);",
        "return (",
        '  <div className={hovered ? "ring" : ""} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>',
        "    {hovered && <ImageUploader />}",
        "  </div>",
        ");",
      ],
      'import { ImageUploader } from "./image-uploader";',
    ),
    "src/context.tsx": component(
      [
        "const [hovered, setHovered] = useState(false);",
        "return (",
        '  <li className={hovered ? "bg-gray-50" : ""} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>',
        "    <CardContext.Provider value={{ hovered }}>{props.children}</CardContext.Provider>",
        "  </li>",
        ");",
      ],
      'import { CardContext } from "./card-context";',
    ),
    "src/callback.tsx": component(
      [
        "const [hovered, setHovered] = useState(false);",
        "return (",
        "  <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>",
        '    <div className={hovered ? "opacity-100" : "opacity-0"}>',
        "      <Toolbelt onRemove={props.remove} />",
        "    </div>",
        '    <img alt="" className={hovered ? "brightness-90" : ""} src={props.src} />',
        "  </div>",
        ");",
      ],
      'import { Toolbelt } from "./toolbelt";',
    ),
    "src/local.tsx": [
      'import { useState } from "react";',
      "",
      "function Overlay({ visible }: { visible: boolean }) {",
      "  return (",
      '    <div className={visible ? "opacity-100" : "opacity-0"}>',
      '      <button type="button">Delete</button>',
      "    </div>",
      "  );",
      "}",
      "",
      "export function Photo({ src }: { src: string }) {",
      "  const [hovered, setHovered] = useState(false);",
      "  return (",
      "    <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>",
      '      <img alt="" className={hovered ? "brightness-90" : ""} src={src} />',
      "      <Overlay visible={hovered} />",
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result).toStrictEqual({
    "src/callback.tsx": [],
    "src/context.tsx": [],
    "src/flyout.tsx": [],
    "src/hover-card.tsx": [],
    "src/local.tsx": [],
    "src/uploader.tsx": [],
  });
});

test("reports icons, images and styling props on components it can't read", () => {
  const result = lint(rule, {
    "src/icons.tsx": component(
      [
        "const [hovered, setHovered] = useState(false);",
        "return (",
        '  <button onClick={props.next} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} type="button">',
        "    Next",
        "    {hovered ? <ArrowRight /> : <ChevronRight />}",
        "    <StarIcon filled={hovered} />",
        "  </button>",
        ");",
      ],
      'import { ArrowRight, ChevronRight } from "lucide-react";\nimport { StarIcon } from "./star";',
    ),
    "src/styled.tsx": component(
      [
        "const [hovered, setHovered] = useState(false);",
        "return (",
        "  <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>",
        '    <Image alt="" className={hovered ? "scale-105" : ""} onLoad={props.loaded} src={props.src} />',
        '    <Blur animate={hovered ? "visible" : "hidden"} />',
        "  </div>",
        ");",
      ],
      'import Image from "next/image";\nimport { Blur } from "./blur";',
    ),
    "src/chart.tsx": component(
      [
        "const [active, setActive] = useState(false);",
        "return (",
        '  <Bar dataKey="visits" fill={active ? "#111" : "#888"} onMouseEnter={() => setActive(true)} onMouseLeave={() => setActive(false)} />',
        ");",
      ],
      'import { Bar } from "recharts";',
    ),
  });

  expect(result).toStrictEqual({
    "src/chart.tsx": [message("active", "setActive")],
    "src/icons.tsx": [message("hovered", "setHovered")],
    "src/styled.tsx": [message("hovered", "setHovered")],
  });
});

const card = (body: string) =>
  component([
    "const [hover, setHover] = useState(false);",
    "return " + body + ";",
  ]);

test("uses the hook bindings and effective handlers, and leaves media controls reachable", () => {
  const pair =
    "onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}";
  const styled = `className={hover ? "active" : ""} ${pair}`;
  const result = lint(rule, {
    "src/state.tsx": card(`rows.map(({hover}) => <div ${styled} />)`),
    "src/setter.tsx": card(`rows.map(({setHover}) => <div ${styled} />)`),
    "src/video.tsx": card(`<div ${pair}>{hover && <video controls />}</div>`),
    "src/audio.tsx": card(`<div ${pair}>{hover && <audio controls />}</div>`),
    "src/after.tsx": card(`<div ${styled} {...{onMouseEnter:undefined}} />`),
    "src/before.tsx": card(
      `<div {...props} ${styled} onTouchMove={() => track()} />`,
    ),
  });
  expect(result).toStrictEqual({
    "src/state.tsx": [],
    "src/setter.tsx": [],
    "src/video.tsx": [],
    "src/audio.tsx": [],
    "src/after.tsx": [],
    "src/before.tsx": [message("hover", "setHover")],
  });
});
