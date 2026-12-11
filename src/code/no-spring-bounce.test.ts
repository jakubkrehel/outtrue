import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-spring-bounce";

const page = (body: string) =>
  `import { motion, MotionConfig, spring, useSpring } from "motion/react";\n\n${body}`;

const messages = (code: string) =>
  lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"];

test("reports a bounce above 0", () => {
  expect(
    messages(
      page(
        'export const Panel = () => <motion.div animate={{ x: 0 }} transition={{ type: "spring", duration: 0.4, bounce: 0.2 }} />;\nexport const sequence = [[".card", { x: 100 }, { type: "spring", bounce: 0.3, at: "<" }]];\nexport const options = { type: "spring", bounce: 0.25, reduceMotion: true };\n',
      ),
    ),
  ).toStrictEqual([
    "bounce: 0.2 makes this spring overshoot its target. Write bounce: 0.",
    "bounce: 0.3 makes this spring overshoot its target. Write bounce: 0.",
    "bounce: 0.25 makes this spring overshoot its target. Write bounce: 0.",
  ]);
});

test("reports a duration spring that leaves out the bounce", () => {
  expect(
    messages(
      page(
        'export const SPRING = { type: "spring", duration: 0.4 } as const;\n',
      ),
    ),
  ).toStrictEqual([
    "duration: 0.4 with no bounce gives this spring Motion's default bounce, so it overshoots its target. Add bounce: 0.",
  ]);
});

test("reports a visualDuration spring with no bounce, which Motion ignores", () => {
  expect(
    messages(
      page('export const SPRING = { type: "spring", visualDuration: 0.3 };\n'),
    ),
  ).toStrictEqual([
    "visualDuration: 0.3 with no bounce is ignored, so this spring falls back to Motion's stiffness 100 and damping 10, which overshoot the target by 16%. Add bounce: 0.",
  ]);
});

test("reports a bare spring", () => {
  expect(
    messages(
      page(
        'export const Layout = ({ children }) => <MotionConfig transition={{ type: "spring" }}>{children}</MotionConfig>;\n',
      ),
    ),
  ).toStrictEqual([
    'type: "spring" with no duration, bounce or physics falls back to Motion\'s stiffness 100 and damping 10, which overshoot the target by 16%. Add duration: 0.3 and bounce: 0.',
  ]);
});

test("reports physics that overshoot, filling in Motion's defaults", () => {
  expect(
    messages(
      page(
        'export const a = { type: "spring", stiffness: 300, damping: 20 };\nexport const b = { type: "spring", stiffness: 300 };\nexport const c = { type: "spring", mass: 2 };\nexport const d = { type: "spring", damping: 4 };\nexport const e = { type: "spring", damping: 25, stiffness: 300 };\n',
      ),
    ),
  ).toStrictEqual([
    "stiffness: 300 with damping: 20 overshoots its target by 11%. Write damping: 35.",
    "stiffness: 300 with the default damping of 10 overshoots its target by 39%. Write damping: 35.",
    "mass: 2 with the default stiffness of 100 and the default damping of 10 overshoots its target by 31%. Write damping: 29.",
    "damping: 4 with the default stiffness of 100 overshoots its target by 53%. Write damping: 20.",
    "stiffness: 300 with damping: 25 overshoots its target by 4%. Write damping: 35.",
  ]);
});

test("reads physics and bounces from constants", () => {
  expect(
    messages(
      page(
        'const STIFFNESS = 400;\nconst BOUNCE = 0.3;\n\nexport const a = { type: "spring", stiffness: STIFFNESS, damping: 10 };\nexport const b = { type: "spring", duration: 0.3, bounce: BOUNCE };\n',
      ),
    ),
  ).toStrictEqual([
    "stiffness: STIFFNESS with damping: 10 overshoots its target by 44%. Write damping: 40.",
    "bounce: BOUNCE makes this spring overshoot its target. Write bounce: 0.",
  ]);
});

test("reports a bounce in either branch of a condition", () => {
  expect(
    messages(
      page(
        'export const Panel = ({ open }) => <motion.div animate={{ x: 0 }} transition={{ type: "spring", duration: 0.3, bounce: open ? 0.2 : 0 }} />;\n',
      ),
    ),
  ).toStrictEqual([
    "bounce: open ? 0.2 : 0 makes this spring overshoot its target. Write bounce: 0.",
  ]);
});

test("reports useSpring and springValue options", () => {
  expect(
    messages(
      page(
        "export function Cursor({ x }) {\n  const a = useSpring(x, { stiffness: 200, damping: 5, mass: 0.5 });\n  const b = useSpring(x);\n  const c = useSpring(x, { visualDuration: 0.3 });\n  const d = useSpring(x, { restDelta: 0.001 });\n  const e = useSpring(x, { visualDuration: 0.3, bounce: 0.2 });\n  return [a, b, c, d, e];\n}\n",
      ),
    ),
  ).toStrictEqual([
    "stiffness: 200 with damping: 5 and mass: 0.5 overshoots its target by 44%. Write damping: 20.",
    "useSpring with no options falls back to Motion's stiffness 100 and damping 10, which overshoot the target by 16%. Pass { visualDuration: 0.3, bounce: 0 }.",
    "visualDuration: 0.3 with no bounce is ignored, so this spring falls back to Motion's stiffness 100 and damping 10, which overshoot the target by 16%. Add bounce: 0.",
    "These useSpring options set no duration, bounce or physics, so the spring falls back to Motion's stiffness 100 and damping 10, which overshoot the target by 16%. Add visualDuration: 0.3 and bounce: 0.",
    "bounce: 0.2 makes this spring overshoot its target. Write bounce: 0.",
  ]);

  expect(
    messages(
      'import { springValue } from "motion";\n\nconst options = { stiffness: 400, damping: 10 };\n\nexport const x = springValue(0, options);\n',
    ),
  ).toStrictEqual([
    "stiffness: 400 with damping: 10 overshoots its target by 44%. Write damping: 40.",
  ]);
});

test("reports the spring() generator", () => {
  expect(
    messages(
      page(
        "export const a = { x: { type: spring, bounce: 0.25 } };\nexport const b = spring(0.3);\nexport const c = spring(0.3, 0.2);\nexport const d = spring({ stiffness: 400, damping: 10 });\n",
      ),
    ),
  ).toStrictEqual([
    "bounce: 0.25 makes this spring overshoot its target. Write bounce: 0.",
    "spring(0.3) leaves out the bounce, so Motion gives the spring its default bounce and it overshoots its target. Pass 0 as the second argument.",
    "0.2 as the bounce of spring() makes the spring overshoot its target. Pass 0.",
    "stiffness: 400 with damping: 10 overshoots its target by 44%. Write damping: 40.",
  ]);
});

test("reports a bounce added to a spread spring", () => {
  expect(
    messages(
      page(
        'import { SPRING_SLOW } from "@/lib/motion";\n\nconst SPRING_MEDIUM = { type: "spring", duration: 0.3, bounce: 0 } as const;\n\nexport const a = { ...SPRING_MEDIUM, bounce: 0.2 };\nexport const b = { ...SPRING_SLOW, bounce: 0.1 };\n',
      ),
    ),
  ).toStrictEqual([
    "bounce: 0.2 makes this spring overshoot its target. Write bounce: 0.",
    "bounce: 0.1 makes this spring overshoot its target. Write bounce: 0.",
  ]);
});

test("reports a literal spring in a file that does not import Motion, when the project has Motion", () => {
  const code =
    'export const DRAG_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0.15 };\nexport const Card = () => <Sheet transition={{ type: "spring" }} />;\n';

  expect(
    lint(rule, {
      "apps/web/package.json": JSON.stringify({
        dependencies: { motion: "^12.0.0" },
      }),
      "apps/web/src/constants.tsx": code,
      "src/constants.tsx": code,
    }),
  ).toStrictEqual({
    "apps/web/package.json": [],
    "apps/web/src/constants.tsx": [
      "bounce: 0.15 makes this spring overshoot its target. Write bounce: 0.",
      'type: "spring" with no duration, bounce or physics falls back to Motion\'s stiffness 100 and damping 10, which overshoot the target by 16%. Add duration: 0.3 and bounce: 0.',
    ],
    "src/constants.tsx": [],
  });
});

test("leaves springs with no bounce and physics that settle", () => {
  expect(
    messages(
      page(
        'export const a = { type: "spring", duration: 0.3, bounce: 0 };\nexport const b = { type: "spring", visualDuration: 0.3, bounce: 0 };\nexport const c = { type: "spring", stiffness: 550, damping: 47 };\nexport const d = { type: "spring", stiffness: 300, damping: 30 };\nexport const e = { type: "spring", damping: 20 };\nexport const f = { type: "spring", duration: 0 };\nexport const g = useSpring(0, { bounce: 0 });\nexport const h = spring(0.3, 0);\nexport const i = { type: "spring", visualDuration: 0.3, duration: 0.5 };\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves what it cannot read", () => {
  expect(
    messages(
      page(
        'import { SPRING_FAST } from "@/lib/motion";\n\nexport const a = { ...SPRING_FAST, duration: 0.4 };\nexport const b = ({ bounciness }) => ({ type: "spring", bounce: bounciness });\nexport const c = { type: "spring", stiffness: 300, damping: 20, ...SPRING_FAST };\nexport const d = { type: "spring", bounce: 0.2, ...SPRING_FAST };\nexport const e = (config) => useSpring(0, config);\nexport const f = (kind) => ({ type: kind, bounce: 0.2 });\nexport function g(springConfig = { stiffness: 100, damping: 10 }) {\n  return useSpring(0, springConfig);\n}\nexport const h = { type: "spring", duration: 0.3, inherit: true };\nexport const i = { type: "spring", stiffness: 300, inherit: true };\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves transitions that are not springs", () => {
  expect(
    messages(
      page(
        'const TWEEN = { duration: 0.2, ease: "easeOut" };\n\nexport const a = { duration: 0.2, ease: "easeOut" };\nexport const b = { type: "inertia", bounceStiffness: 500, bounceDamping: 10 };\nexport const c = { duration: 0.3, bounce: 0.2 };\nexport const d = { ...TWEEN, bounce: 0.2 };\nexport const e = { type: "tween", stiffness: 100 };\nexport const f = { ...SPRING, type: "tween", bounce: 0.2 };\nexport const g = { type: "spring", duration: 300, springDamping: 0.7 };\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves data that names a spring in a file that imports Motion", () => {
  expect(
    messages(
      page(
        'const LABEL = "Spring";\n\nexport const EASINGS = [{ type: "spring", label: "Spring" }, { type: "tween", label: "Tween" }];\nexport const steps = [{ type: "spring", id: 1 }];\nexport const picked = { type: "spring", name: LABEL, bounce: 0.2 };\nexport const toy = { ...SPRING, bounce: 0.2, color: "red" };\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves objects outside Motion that only share a spring's name", () => {
  expect(
    messages(
      'export const easing = { type: "spring" };\nexport const filters = [{ type: "spring", label: "Spring" }];\nexport const toy = { bounce: 0.2, ...rest };\n',
    ),
  ).toStrictEqual([]);
});

test("fixes the bounce, a missing bounce and the damping", () => {
  expect(
    fixed(
      rule,
      page(
        'export const a = { type: "spring", duration: 0.4, bounce: 0.2 };\nexport const b = { type: "spring", duration: 0.4 };\nexport const c = { type: "spring", stiffness: 300, damping: 20 };\nexport const d = { type: "spring", stiffness: 300 };\nexport const e = spring(0.3);\nexport const f = spring(0.3, 0.2);\nexport const g = { type: "spring" };\nexport const h = { type: "spring", duration: 0.3, bounce: open ? 0.2 : 0 };\n',
      ),
    ),
  ).toBe(
    page(
      'export const a = { type: "spring", duration: 0.4, bounce: 0 };\nexport const b = { type: "spring", duration: 0.4, bounce: 0 };\nexport const c = { type: "spring", stiffness: 300, damping: 35 };\nexport const d = { type: "spring", stiffness: 300, damping: 35 };\nexport const e = spring(0.3, 0);\nexport const f = spring(0.3, 0);\nexport const g = { type: "spring" };\nexport const h = { type: "spring", duration: 0.3, bounce: open ? 0.2 : 0 };\n',
    ),
  );
});
