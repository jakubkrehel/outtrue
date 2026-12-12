import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/pausable-video";

const page = (body: string) =>
  `import { motion } from "motion/react";\n\nexport default function Fixture(props: { autoPlay?: boolean; loop?: boolean; controls?: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const message = (written: string) =>
  `${written} plays forever with no way to stop it, and WCAG 2.2.2 requires a way to pause motion that runs past 5 seconds. Add controls, or a pause button that calls pause() through a ref.`;

test("reports a looping autoplay video with nothing to pause it", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<video autoPlay loop muted playsInline preload="metadata" src="/a.mp4" />',
        '<video autoPlay={true} loop={true} muted src="/a.mp4" />',
        '<video autoplay loop muted playsinline src="/a.mp4" />',
        '<motion.video autoPlay loop muted animate={{ opacity: 1 }} src="/a.mp4" />',
        '<video autoPlay loop muted controls={false} src="/a.mp4" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    message("<video autoPlay loop>"),
    message("<video autoPlay loop>"),
    message("<video autoplay loop>"),
    message("<motion.video autoPlay loop>"),
    message("<video autoPlay loop>"),
  ]);
});

test("leaves a video with controls or a way to reach it", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<video autoPlay loop muted playsInline controls src="/a.mp4" />',
        '<video autoPlay loop muted controls={props.controls} src="/a.mp4" />',
        '<video ref={(video) => video?.pause()} autoPlay loop muted src="/a.mp4" />',
        '<video id="hero-video" autoPlay loop muted src="/a.mp4" />',
        '<video autoPlay loop muted onClick={(event) => event.currentTarget.pause()} src="/a.mp4" />',
        '<video autoPlay loop muted on:click={() => undefined} src="/a.mp4" />',
        '<video {...props} autoPlay loop muted src="/a.mp4" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a video that plays once, waits or is passed its settings", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<video autoPlay muted playsInline src="/intro.mp4" />',
        '<video loop muted src="/clip.mp4" />',
        '<video autoPlay={props.autoPlay} loop={props.loop} muted src="/a.mp4" />',
        '<video autoPlay={!props.controls} loop muted src="/a.mp4" />',
        '<video autoPlay={false} loop muted src="/a.mp4" />',
        '<video autoPlay loop={false} muted src="/a.mp4" />',
        '<Video autoPlay loop muted src="/a.mp4" />',
        '<audio autoPlay loop src="/a.mp3" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a video shown by a condition on its data", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      "export default function Card({ video }: { video?: string }) {",
      "  const hasVideo = Boolean(video);",
      "  return (",
      "    <div>",
      "      {video ? <video autoPlay loop muted src={video} /> : null}",
      "      {hasVideo && (",
      '        <div className="absolute inset-0">',
      "          <video autoPlay loop muted src={video} />",
      "        </div>",
      "      )}",
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    message("<video autoPlay loop>"),
    message("<video autoPlay loop>"),
  ]);
});

test("leaves a video that a toggle, a dialog or a popup can hide", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { useState } from "react";',
      "",
      "export default function Hero() {",
      "  const [playing, setPlaying] = useState(true);",
      "  const { value: open } = useBoolean(false);",
      "  return (",
      "    <div>",
      "      {playing ? (",
      '        <video autoPlay loop muted src="/hero.mp4" />',
      "      ) : (",
      '        <img alt="" src="/hero.jpg" />',
      "      )}",
      '      <button type="button" onClick={() => setPlaying(!playing)}>',
      '        {playing ? "Pause" : "Play"}',
      "      </button>",
      '      {open && <div><video autoPlay loop muted src="/demo.mp4" /></div>}',
      '      <dialog open><video autoPlay loop muted src="/demo.mp4" /></dialog>',
      '      <DialogContent><video autoPlay loop muted src="/demo.mp4" /></DialogContent>',
      '      <div aria-label="Preview" role="dialog"><video autoPlay loop muted src="/demo.mp4" /></div>',
      '      <HoverCardContent><video autoPlay loop muted src="/preview.mp4" /></HoverCardContent>',
      '      <Popover.Popup><video autoPlay loop muted src="/whats-new.mp4" /></Popover.Popup>',
      '      <CollapsibleContent><video autoPlay loop muted src="/demo.mp4" /></CollapsibleContent>',
      '      <details><summary>Demo</summary><video autoPlay loop muted src="/demo.mp4" /></details>',
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a video inside a provider, which always shows its children", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      "export default function Page() {",
      "  return (",
      "    <TooltipProvider>",
      "      <ModalProvider>",
      '        <video autoPlay loop muted src="/hero.mp4" />',
      "      </ModalProvider>",
      "      <Tooltip.Provider>",
      '        <video autoPlay loop muted src="/demo.mp4" />',
      "      </Tooltip.Provider>",
      "    </TooltipProvider>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    message("<video autoPlay loop>"),
    message("<video autoPlay loop>"),
  ]);
});

test("leaves a video that Solid shows behind a signal", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { createSignal, Match, Show, Switch } from "solid-js";',
      "",
      "export default function Hero(props: { src?: string }) {",
      "  const [open, setOpen] = createSignal(false);",
      "  return (",
      "    <div>",
      '      <Show when={open()}><video autoplay loop muted src="/a.mp4" /></Show>',
      "      <Switch>",
      '        <Match when={open()}><video autoplay loop muted src="/b.mp4" /></Match>',
      "      </Switch>",
      '      <button type="button" onClick={() => setOpen(!open())}>Preview</button>',
      "      <Show when={props.src}><video autoplay loop muted src={props.src} /></Show>",
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    message("<video autoplay loop>"),
  ]);
});
