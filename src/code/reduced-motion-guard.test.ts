import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/reduced-motion-guard";

const component = (
  body: string,
  imports = 'import { motion } from "motion/react";',
) =>
  `${imports}\n\nexport function Fixture(props: { open: boolean }) {\n  return (\n    <div>\n      ${body}\n    </div>\n  );\n}\n`;

const moves = (element: string, names: string) =>
  `<${element}> animates ${names}, and nothing in this project turns Motion down for reduced motion, so it still moves when the system asks for less. Wrap the app in <MotionConfig reducedMotion="user">, or branch on useReducedMotion() here.`;

const transformed = (element: string, keys: string) =>
  `<${element}> animates transform, which <MotionConfig reducedMotion="user"> leaves running, so it still moves when the system asks for less. Write ${keys} in its place, which MotionConfig turns off, or branch on useReducedMotion() here.`;

const unguardedTransform = `<motion.div> animates transform, and nothing in this project turns Motion down for reduced motion, so it still moves when the system asks for less. Write y in its place and wrap the app in <MotionConfig reducedMotion="user">, or branch on useReducedMotion() here.`;

const blurred = (element: string) =>
  `<${element}> animates filter, which <MotionConfig reducedMotion="user"> leaves running, so the blur still plays when the system asks for less. Branch on useReducedMotion() here and keep only opacity when it returns true.`;

const providers = `"use client";

import { MotionConfig } from "motion/react";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <main>{children}</main>
    </MotionConfig>
  );
}
`;

const path = "src/components/card.tsx";

test("reports movement, entrance scale and shared layout in a project with no guard", () => {
  const result = lint(rule, {
    [path]: component(
      [
        "<motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} />",
        "<motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} />",
        '<motion.span layoutId="active-tab" className="absolute inset-0" />',
        "<motion.li layout initial={{ x: -8 }} animate={{ x: 0 }} />",
        "<motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} />",
        "<motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1, y: [8, 0] }} />",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    moves("motion.div", "y"),
    moves("motion.div", "scale"),
    moves("motion.span", "layoutId"),
    moves("motion.li", "x and layout"),
    moves("motion.button", "scale"),
    moves("motion.p", "y"),
  ]);
});

test("reads variants named by a label, from a constant, a function and a parent", () => {
  const result = lint(rule, {
    [path]: `import { motion } from "motion/react";

const list = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

const item = {
  hidden: { opacity: 0, y: 12 },
  shown: (index: number) => ({ opacity: 1, y: 0, transition: { delay: index * 0.05 } }),
};

export function Fixture(props: { items: string[] }) {
  const fade = { hidden: { opacity: 0 }, shown: { opacity: 1 } };
  return (
    <motion.ul variants={list} initial="hidden" animate="shown">
      {props.items.map((entry) => (
        <motion.li key={entry} variants={item}>
          {entry}
        </motion.li>
      ))}
      <motion.li variants={fade}>Last</motion.li>
      <motion.li variants={item} initial="hidden" animate={["shown"]} />
    </motion.ul>
  );
}
`,
  });

  expect(result[path]).toStrictEqual([
    moves("motion.li", "y"),
    moves("motion.li", "y"),
  ]);
});

test("reads m elements, namespace imports and components made with motion.create", () => {
  const result = lint(rule, {
    "src/components/lazy.tsx": component(
      "<m.div initial={{ y: 8 }} animate={{ y: 0 }} />",
      'import * as m from "motion/react-m";',
    ),
    "src/components/server.tsx": component(
      "<motion.section initial={{ x: -24 }} animate={{ x: 0 }} />",
      'import * as motion from "motion/react-client";',
    ),
    "src/components/link.tsx": `import Link from "next/link";
import { motion } from "framer-motion";

export function Fixture() {
  return <MotionLink href="/" whileHover={{ y: -2 }} />;
}

const MotionLink = motion.create(Link);
`,
  });

  expect(result["src/components/lazy.tsx"]).toStrictEqual([
    moves("m.div", "y"),
  ]);
  expect(result["src/components/server.tsx"]).toStrictEqual([
    moves("motion.section", "x"),
  ]);
  expect(result["src/components/link.tsx"]).toStrictEqual([
    moves("MotionLink", "y"),
  ]);
});

test("leaves opacity, the press, a drag, a rotation and targets it cannot read", () => {
  const result = lint(rule, {
    [path]: component(
      [
        "<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} />",
        "<motion.button whileTap={{ scale: 0.96 }} />",
        "<motion.button animate={{ scale: 1 }} whileTap={{ scale: 0.95 }} />",
        '<motion.div drag="x" dragConstraints={{ left: -116, right: 116 }} whileHover={{ scale: 1.1 }} />',
        "<motion.div animate={{ rotate: props.open ? 180 : 0 }} />",
        '<motion.svg animate={{ rotate: 360 }} transition={{ repeat: Infinity, ease: "linear", duration: 1 }} />',
        "<motion.div initial={{ y: 12 }} />",
        "<motion.div animate={{ y: 0, x: 0 }} />",
        '<motion.div variants={props.open ? undefined : undefined} initial="hidden" animate="shown" />',
        "<motion.div layout={false} />",
        "<motion.div animate={{ height: props.open ? 'auto' : 0 }} />",
      ].join("\n      "),
    ),
    "src/components/controls.tsx": `import { motion, useAnimation } from "motion/react";

export function Fixture(props: { motionProps: object }) {
  const controls = useAnimation();
  return (
    <>
      <motion.div animate={controls} />
      <motion.div {...props.motionProps} />
    </>
  );
}
`,
  });

  expect(result[path]).toHaveLength(0);
  expect(result["src/components/controls.tsx"]).toHaveLength(0);
});

test("leaves an offset that is the same in every state", () => {
  const result = lint(rule, {
    [path]: component(
      [
        '<motion.div className="absolute left-1/2" initial={{ opacity: 0, x: "-50%" }} animate={{ opacity: 1, x: "-50%" }} exit={{ opacity: 0, x: "-50%" }} />',
        '<motion.div initial={false} animate={{ x: "-50%", y: 0 }} />',
        '<motion.div style={{ x: "-50%" }} animate={{ x: "-50%", opacity: 1 }} />',
        '<motion.div initial={{ y: "0%" }} animate={{ y: "0px" }} />',
        '<motion.div variants={{ hidden: { opacity: 0, x: "-50%" }, shown: { opacity: 1, x: "-50%" } }} initial="hidden" animate="shown" />',
        "<motion.div animate={{ x: undefined }} />",
        "<motion.div layoutId={undefined} />",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("names only the keys that move", () => {
  const result = lint(rule, {
    [path]: component(
      [
        '<motion.div initial={false} animate={{ rotate: 45, scale: props.open ? 1.2 : 1, x: "-50%" }} />',
        '<motion.div initial={{ opacity: 0, x: "-50%", y: 8 }} animate={{ opacity: 1, x: "-50%", y: 0 }} />',
        '<motion.div initial={false} animate={{ x: "-50%" }} exit={{ x: "-50%", y: 8 }} />',
        '<motion.div style={{ x: "-50%" }} animate={{ x: 0 }} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    moves("motion.div", "scale"),
    moves("motion.div", "y"),
    moves("motion.div", "y"),
    moves("motion.div", "x"),
  ]);
});

test("leaves a child that does not inherit its parent's labels", () => {
  const result = lint(rule, {
    [path]: `import { motion } from "motion/react";

const toggled = { open: { y: 0 }, closed: { y: 20 } };

export function Fixture(props: { open: boolean }) {
  return (
    <>
      <motion.ul initial="closed" animate="open">
        <motion.li variants={toggled} inherit={false} />
      </motion.ul>
      <motion.ul initial={false} animate={props.open ? "open" : "closed"}>
        <motion.li variants={toggled} />
      </motion.ul>
    </>
  );
}
`,
  });

  expect(result[path]).toStrictEqual([moves("motion.li", "y")]);
});

test("leaves a file that branches on the preference", () => {
  const result = lint(rule, {
    "src/components/hook.tsx": `import { motion, useReducedMotion } from "motion/react";

export function Fixture() {
  const reduce = useReducedMotion();
  return <motion.div animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }} initial={{ y: 12 }} />;
}
`,
    "src/components/query.tsx": component(
      '<motion.div initial={{ y: 12 }} animate={{ y: 0 }} className="motion-safe:transition-opacity" />',
    ),
    "src/components/other.tsx": component(
      "<motion.div initial={{ y: 12 }} animate={{ y: 0 }} />",
      'import { motion } from "some-other-motion";',
    ),
  });

  expect(result["src/components/hook.tsx"]).toHaveLength(0);
  expect(result["src/components/query.tsx"]).toHaveLength(0);
  expect(result["src/components/other.tsx"]).toHaveLength(0);
});

test("leaves a local MotionConfig", () => {
  const result = lint(rule, {
    "src/components/own.tsx": `import { MotionConfig, motion } from "motion/react";

export function Fixture() {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div animate={{ x: 100 }} />
    </MotionConfig>
  );
}
`,
  });
  expect(result["src/components/own.tsx"]).toHaveLength(0);
});

test("leaves every file once the app has a MotionConfig with reducedMotion", () => {
  const result = lint(rule, {
    "src/app/providers.tsx": providers,
    [path]: component(
      [
        "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
        '<motion.span layoutId="indicator" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("finds the guard anywhere in a monorepo", () => {
  const files = {
    "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n  - "packages/*"\n',
    "apps/web/package.json": JSON.stringify({ name: "web" }),
    "apps/web/src/app/providers.tsx": providers,
    "packages/ui/package.json": JSON.stringify({ name: "ui" }),
    "packages/ui/src/card.tsx": component(
      "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
    ),
  };

  expect(lint(rule, files)["packages/ui/src/card.tsx"]).toHaveLength(0);

  const unguarded = lint(rule, {
    ...files,
    "apps/web/src/app/providers.tsx": providers.replace(
      ' reducedMotion="user"',
      "",
    ),
  });

  expect(unguarded["packages/ui/src/card.tsx"]).toStrictEqual([
    moves("motion.div", "y"),
  ]);
});

test("finds the guard in a workspace declared in package.json", () => {
  const result = lint(rule, {
    "package.json": JSON.stringify({ workspaces: ["apps/*"] }),
    "apps/site/package.json": JSON.stringify({ name: "site" }),
    "apps/site/src/app/layout.tsx": providers,
    "apps/docs/package.json": JSON.stringify({ name: "docs" }),
    "apps/docs/src/card.tsx": component(
      "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
    ),
  });

  expect(result["apps/docs/src/card.tsx"]).toHaveLength(0);
});

test("stops looking for a workspace at the repository root", () => {
  const result = lint(rule, {
    "package.json": JSON.stringify({ workspaces: ["apps/*", "vendor/*"] }),
    "apps/site/package.json": JSON.stringify({ name: "site" }),
    "apps/site/src/app/layout.tsx": providers,
    "vendor/kit/.git/HEAD": "ref: refs/heads/main\n",
    "vendor/kit/package.json": JSON.stringify({ name: "kit" }),
    "vendor/kit/src/card.tsx": component(
      "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
    ),
    "vendor/module/.git": "gitdir: ../../.git/modules/module\n",
    "vendor/module/package.json": JSON.stringify({ name: "module" }),
    "vendor/module/src/card.tsx": component(
      "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
    ),
  });

  expect(result["vendor/kit/src/card.tsx"]).toStrictEqual([
    moves("motion.div", "y"),
  ]);
  expect(result["vendor/module/src/card.tsx"]).toHaveLength(0);
});

test("does not count a stylesheet reset, reducedMotion never, a test setup or built files", () => {
  const result = lint(rule, {
    "src/app/globals.css":
      "@media (prefers-reduced-motion: reduce) {\n  * {\n    animation-duration: 0.01ms !important;\n    transition-duration: 0.01ms !important;\n  }\n}\n",
    "src/app/never.tsx": `import { MotionConfig } from "motion/react";

export function Never({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="never">{children}</MotionConfig>;
}
`,
    "src/test/setup.ts":
      'import { MotionGlobalConfig } from "motion/react";\n\nMotionGlobalConfig.skipAnimations = true;\n',
    "dist/providers.tsx": providers,
    "node_modules/kit/providers.tsx": providers,
    ".next/server/providers.tsx": providers,
    [path]: component("<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />"),
  });

  expect(result[path]).toStrictEqual([moves("motion.div", "y")]);
});

test("does not count a test setup file outside a test folder", () => {
  const skip =
    'import { MotionGlobalConfig } from "motion/react";\n\nMotionGlobalConfig.skipAnimations = true;\n';
  const card = component(
    "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
  );

  for (const setup of [
    "vitest.setup.ts",
    "jest.setup.js",
    "src/setupTests.ts",
    "src/test-utils/motion.ts",
  ]) {
    expect(lint(rule, { [setup]: skip, [path]: card })[path]).toStrictEqual([
      moves("motion.div", "y"),
    ]);
  }
});

test("counts a reducedMotion passed to MotionConfig as an object", () => {
  const card = component(
    "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
  );
  const spread = lint(rule, {
    "src/app/providers.tsx": `import { MotionConfig } from "motion/react";

const config = { reducedMotion: "user" } as const;

export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig {...config}>{children}</MotionConfig>;
}
`,
    [path]: card,
  });
  const created = lint(rule, {
    "src/app/providers.js": `import { MotionConfig } from "motion/react";
import { createElement } from "react";

export const Providers = ({ children }) =>
  createElement(MotionConfig, { reducedMotion: "user" }, children);
`,
    [path]: card,
  });
  const never = lint(rule, {
    "src/app/providers.js": `import { MotionConfig } from "motion/react";
import { createElement } from "react";

export const Providers = ({ children }) =>
  createElement(MotionConfig, { reducedMotion: "never" }, children);
`,
    [path]: card,
  });

  expect(spread[path]).toHaveLength(0);
  expect(created[path]).toHaveLength(0);
  expect(never[path]).toStrictEqual([moves("motion.div", "y")]);
});

test("counts MotionGlobalConfig in app code as a guard", () => {
  const result = lint(rule, {
    "src/app/motion.ts":
      'import { MotionGlobalConfig } from "motion/react";\n\nMotionGlobalConfig.instantAnimations = true;\n',
    [path]: component("<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />"),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves tests and stories", () => {
  const result = lint(rule, {
    "src/components/card.test.tsx": component(
      "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
    ),
    "src/components/card.stories.tsx": component(
      "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
    ),
  });

  expect(result["src/components/card.test.tsx"]).toHaveLength(0);
  expect(result["src/components/card.stories.tsx"]).toHaveLength(0);
});

test("reports a transform string, which MotionConfig leaves running", () => {
  const result = lint(rule, {
    "src/app/providers.tsx": providers,
    [path]: component(
      [
        '<motion.button initial={{ transform: "translateY(110%)" }} animate={{ transform: "translateY(0%)" }} exit={{ transform: "translateY(110%)" }} />',
        '<motion.div initial={{ transform: "scaleX(0)" }} animate={{ transform: "scaleX(1)" }} />',
        '<motion.div animate={{ transform: props.open ? "rotate(180deg)" : "rotate(0deg)" }} />',
        '<motion.div animate={{ transform: "translateY(0)" }} />',
        "<motion.div initial={{ y: 16 }} animate={{ y: 0 }} />",
        '<motion.a initial={false} animate={{ transform: props.open ? "translateY(0%)" : "translateY(110%)" }} />',
        '<motion.section animate={{ transform: ["translateX(0px)", "translateX(8px)", "translateX(0px)"] }} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    transformed("motion.button", "y"),
    transformed("motion.div", "scaleX"),
    transformed("motion.a", "y"),
    transformed("motion.section", "x"),
  ]);
  expect(
    lint(rule, {
      [path]: component(
        '<motion.div initial={{ transform: "translate(0, -100%)" }} animate={{ transform: "translate(0, 0)" }} />',
      ),
    })[path],
  ).toStrictEqual([unguardedTransform]);
});

test("names the Motion keys a transform string holds, and leaves one that never changes", () => {
  const result = lint(rule, {
    "src/app/providers.tsx": providers,
    [path]: component(
      [
        '<motion.div initial={{ opacity: 0, transform: "translateX(-50%)" }} animate={{ opacity: 1, transform: "translateX(-50%)" }} />',
        '<motion.div initial={{ transform: "translate(-50%, -50%) scale(0.96)" }} animate={{ transform: "translate(-50%, -50%) scale(1)" }} />',
        '<motion.div initial={{ transform: "perspective(800px) rotateY(90deg)" }} animate={{ transform: "perspective(800px) rotateY(0deg)" }} />',
        '<motion.div initial={{ transform: "scale3d(0.9, 0.9, 1)" }} animate={{ transform: "scale3d(1, 1, 1)" }} />',
        '<motion.div initial={{ transform: "matrix(1, 0, 0, 1, 0, 20)" }} animate={{ transform: "matrix(1, 0, 0, 1, 0, 0)" }} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    transformed("motion.div", "x, y and scale"),
    transformed("motion.div", "transformPerspective and rotateY"),
    transformed("motion.div", "scaleX and scaleY"),
    '<motion.div> animates transform, which <MotionConfig reducedMotion="user"> leaves running, so it still moves when the system asks for less. Branch on useReducedMotion() here and keep only opacity when it returns true.',
  ]);
});

test("reports blur where nothing guards it, and under MotionConfig with the filter option", () => {
  const blur =
    '<motion.span initial={{ opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} />';
  const files = {
    "src/app/providers.tsx": providers,
    [path]: component(
      [
        blur,
        '<motion.span animate={{ filter: "grayscale(1)" }} whileHover={{ filter: "grayscale(0)" }} />',
        '<motion.em animate={{ filter: props.open ? "blur(0px)" : "blur(6px)" }} />',
        '<motion.em animate={{ filter: "blur(0px)" }} />',
      ].join("\n      "),
    ),
  };

  expect(lint(rule, files)[path]).toHaveLength(0);
  expect(lint(rule, files, { filter: true })[path]).toStrictEqual([
    blurred("motion.span"),
    blurred("motion.em"),
  ]);
  expect(lint(rule, { [path]: component(blur) })[path]).toStrictEqual([
    blurred("motion.span"),
  ]);
});

test("ignores a local component shadowing the Motion import", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { motion } from "motion/react"; export const Item = ({motion}) => <motion.div initial={{ x: 4 }} animate={{ x: 0 }} />;',
  });
  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("a braced never provider does not guard movement and unknown transforms cannot crash lint", () => {
  const result = lint(rule, {
    "src/app/provider.tsx":
      'import {MotionConfig} from "motion/react"; export const App=()=> <MotionConfig reducedMotion={ "never" }/>;',
    [path]: component(
      '<motion.div initial={{y:12}} animate={{y:0}}/><motion.div initial={{transform:"constructor(10)"}} animate={{transform:"constructor(20)"}}/>',
    ),
  });
  expect(result[path]).toStrictEqual([
    moves("motion.div", "y"),
    expect.stringContaining("<motion.div> animates transform,"),
  ]);
});
