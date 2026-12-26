import ts from "typescript";
import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/reduced-motion-scroll";

const path = "src/components/thread.tsx";

const scrolled = (method: string) =>
  `behavior: "smooth" in ${method}() animates the scroll even when the system asks for reduced motion. Write behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth".`;

const smoothClass = (token: string) =>
  `${token} animates every jump to an anchor even when the system asks for reduced motion. Write motion-safe:${token}.`;

const handlers = (body: string) =>
  `import { useRef } from "react";

export function Thread() {
  const ref = useRef<HTMLDivElement>(null);
${body}
  return <div ref={ref} />;
}
`;

const tailwind = {
  "package.json": JSON.stringify({
    devDependencies: { tailwindcss: "^4.1.0" },
  }),
  "src/app/globals.css": '@import "tailwindcss";\n',
};

const layout = (className: string) =>
  `export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html className="${className}" lang="en">
      <body>{children}</body>
    </html>
  );
}
`;

test("reports a smooth scroll call on the window, an element or a ref", () => {
  const result = lint(rule, {
    [path]: handlers(
      [
        '  const toTop = () => window.scrollTo({ top: 0, behavior: "smooth" });',
        '  const toEnd = () => ref.current?.scrollIntoView({ behavior: "smooth", block: "end" });',
        "  const page = (node: HTMLElement) => node.scrollBy({ left: 200, behavior: 'smooth' });",
        '  const home = () => window.scroll({ top: 0, behavior: "smooth" as const });',
        '  const jump = (options: ScrollToOptions) => window.scrollTo({ ...options, behavior: "smooth" });',
      ].join("\n"),
    ),
  });

  expect(result[path]).toStrictEqual([
    scrolled("scrollTo"),
    scrolled("scrollIntoView"),
    scrolled("scrollBy"),
    scrolled("scroll"),
    scrolled("scrollTo"),
  ]);
});

test("writes the reduced-motion check in place of the literal", () => {
  const code = handlers(
    [
      '  const toTop = () => window.scrollTo({ top: 0, behavior: "smooth" });',
      "  const page = (node: HTMLElement) => node.scrollBy({ left: 200, behavior: 'smooth' });",
      '  const home = () => window.scroll({ top: 0, behavior: "smooth" as const });',
    ].join("\n"),
  );
  const result = fixed(rule, code);

  expect(result).toContain(
    'window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })',
  );
  expect(result).toContain(
    "node.scrollBy({ left: 200, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })",
  );
  expect(result).toContain('behavior: "smooth" as const');
});

test("reports the unguarded call beside a guarded one", () => {
  const result = lint(rule, {
    [path]: `function scrollToStart(node: HTMLElement | null) {
  node?.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
    block: "start",
  });
}

export function useAtBottom() {
  const scrollToBottom = () => {
    window.scrollTo({
      behavior: "smooth",
      top: document.documentElement.scrollHeight,
    });
  };

  return { scrollToBottom, scrollToStart };
}
`,
  });

  expect(result[path]).toStrictEqual([scrolled("scrollTo")]);
});

test("leaves a scroll behind a reduced-motion check", () => {
  const result = lint(rule, {
    [path]: `import { useEffect } from "react";
import { useReducedMotion } from "motion/react";

export function Thread(node: HTMLElement, options: ScrollToOptions) {
  const reduce = useReducedMotion();
  const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const toTop = () => {
    if (reduce) {
      window.scrollTo({ top: 0 });
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const toEnd = () =>
    reduce ? node.scrollIntoView() : node.scrollIntoView({ behavior: "smooth" });
  const page = () => !instant && node.scrollBy({ left: 200, behavior: "smooth" });
  const home = () => {
    if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    window.scroll({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    if (reduce) {
      return;
    }
    const frame = requestAnimationFrame(() => node.scrollIntoView({ behavior: "smooth" }));
    return () => cancelAnimationFrame(frame);
  }, [node, reduce]);

  const chosen = () => {
    node.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
    node.scrollTo({ top: 0, behavior: "instant" });
    node.scrollTo({ top: 0, behavior: "auto" });
    node.scrollTo({ top: 0, behavior: "smooth", ...options });
  };

  return { chosen, home, page, toEnd, toTop };
}
`,
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves scroll helpers that are not the DOM methods, and tests", () => {
  const code = handlers(
    [
      '  const jump = (id: string) => scrollToMessage(id, { behavior: "smooth" });',
      '  const row = (index: number) => virtualizer.scrollToIndex(index, { behavior: "smooth" });',
      '  const view = (node: HTMLElement) => node["scrollIntoView"]({ behavior: "smooth" });',
    ].join("\n"),
  );
  const result = lint(rule, {
    [path]: `declare const virtualizer: { scrollToIndex: (index: number, options: object) => void };
declare function scrollToMessage(id: string, options: object): void;
${code}`,
    "src/components/thread.test.tsx": handlers(
      '  const toTop = () => window.scrollTo({ top: 0, behavior: "smooth" });',
    ),
  });

  expect(result[path]).toHaveLength(0);
  expect(result["src/components/thread.test.tsx"]).toHaveLength(0);
});

test("reports scroll-smooth without motion-safe and writes it", () => {
  const appLayout = "src/app/layout.tsx";
  const result = lint(rule, {
    ...tailwind,
    [appLayout]: layout("scroll-smooth antialiased"),
    "src/components/list.tsx":
      'export const List = () => <ul className="overflow-y-auto md:scroll-smooth" />;\n',
  });

  expect(result[appLayout]).toStrictEqual([smoothClass("scroll-smooth")]);
  expect(result["src/components/list.tsx"]).toStrictEqual([
    smoothClass("md:scroll-smooth"),
  ]);
  expect(
    fixed(rule, layout("scroll-smooth antialiased"), undefined, tailwind),
  ).toContain('className="motion-safe:scroll-smooth antialiased"');
});

test("leaves scroll-smooth that reduced motion already turns off", () => {
  const files = {
    ...tailwind,
    "src/app/layout.tsx": layout("motion-safe:scroll-smooth"),
    "src/components/list.tsx":
      'export const List = () => <ul className="scroll-smooth motion-reduce:scroll-auto" />;\n',
  };

  expect(lint(rule, files)["src/app/layout.tsx"]).toHaveLength(0);
  expect(lint(rule, files)["src/components/list.tsx"]).toHaveLength(0);

  const reset = lint(rule, {
    ...tailwind,
    "src/app/globals.css":
      '@import "tailwindcss";\n\n@media (prefers-reduced-motion: reduce) {\n  html {\n    scroll-behavior: auto !important;\n  }\n}\n',
    "src/app/layout.tsx": layout("scroll-smooth"),
  });

  expect(reset["src/app/layout.tsx"]).toHaveLength(0);
});

test("leaves scroll-smooth when it cannot read the stylesheet or Tailwind", () => {
  const noSheet = lint(rule, {
    "package.json": tailwind["package.json"],
    "src/app/layout.tsx": layout("scroll-smooth"),
  });
  const noTailwind = lint(rule, {
    "src/app/globals.css": tailwind["src/app/globals.css"],
    "src/app/layout.tsx": layout("scroll-smooth"),
  });

  expect(noSheet["src/app/layout.tsx"]).toHaveLength(0);
  expect(noTailwind["src/app/layout.tsx"]).toHaveLength(0);
});

test("reads the stylesheets and class functions it is given", () => {
  const files = {
    "package.json": tailwind["package.json"],
    "src/styles/main.css": '@import "./motion.css";\n',
    "src/styles/motion.css":
      "@media (prefers-reduced-motion: reduce) {\n  * {\n    animation: none !important;\n  }\n}\n",
    "src/app/layout.tsx": `import { tw } from "@/lib/tw";

const root = tw("scroll-smooth");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html className={root}>{children}</html>;
}
`,
  };

  expect(
    lint(rule, files, { theme: ["src/styles/main.css"] })["src/app/layout.tsx"],
  ).toHaveLength(0);
  expect(
    lint(rule, files, { functions: ["tw"], theme: ["src/styles/main.css"] })[
      "src/app/layout.tsx"
    ],
  ).toStrictEqual([smoothClass("scroll-smooth")]);
});

test("fixed scroll calls typecheck alongside custom and shadowed APIs", () => {
  const custom = `type List = { scrollTo(options: { behavior: "smooth" | "auto" }): void };
function custom(list: List, window: List) {
  list.scrollTo({ behavior: "smooth" });
  window.scrollTo({ behavior: "smooth" });
}`;
  const code = custom + '\nwindow.scrollTo({behavior: "smooth"});\n';
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([
    scrolled("scrollTo"),
  ]);
  const output = fixed(rule, code);
  expect(output).toContain(custom);
  expect(output).toContain('"instant"');
  const options = {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    types: [],
    target: ts.ScriptTarget.ESNext,
  };
  const host = ts.createCompilerHost(options);
  const read = host.readFile;
  host.readFile = (file) => (file === path ? output : read(file));
  const program = ts.createProgram([path], options, host);
  expect(program.getSourceFile(path)?.text).toBe(output);
  expect(
    ts.getPreEmitDiagnostics(program).map((d) => d.messageText),
  ).toStrictEqual([]);
});

test("does not introduce a call to a shadowing parameter", () => {
  const code =
    'function go(matchMedia: boolean) { window.scrollTo({behavior: "smooth"}) }\n';
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([
    scrolled("scrollTo").replace("matchMedia", "globalThis.matchMedia"),
  ]);
  expect(fixed(rule, code)).toBe(code);
});
test("a preference check that falls through still scrolls", () => {
  const code =
    'if (matchMedia("(prefers-reduced-motion: reduce)").matches) warn(); window.scrollTo({behavior:"smooth"});';
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([
    scrolled("scrollTo"),
  ]);
});
test("requires both a reduced-motion query and a scroll reset", () => {
  const files = {
    ...tailwind,
    "src/app/globals.css":
      '@import "tailwindcss"; @media (prefers-reduced-motion:no-preference){html{scroll-behavior:auto}} @media (prefers-reduced-motion:reduce){html{scroll-behavior:smooth}}',
    "src/app/layout.tsx": layout("scroll-smooth"),
  };
  expect(lint(rule, files)["src/app/layout.tsx"]).toStrictEqual([
    smoothClass("scroll-smooth"),
  ]);
});
