import type { Linter } from "eslint";

import { concentricRadius } from "./code/concentric-radius.ts";
import { copyTerms } from "./code/copy-terms.ts";
import { crossFadeWillChange } from "./code/cross-fade-will-change.ts";
import { devOnlyImports } from "./code/dev-only-imports.ts";
import { disableNeedsReason } from "./code/disable-needs-reason.ts";
import { explicitDateLocale } from "./code/explicit-date-locale.ts";
import { noComments } from "./code/no-comments.ts";
import { noDynamicLayout } from "./code/no-dynamic-layout.ts";
import { noLayoutAnimation } from "./code/no-layout-animation.ts";
import { noLayoutIdEnterExit } from "./code/no-layout-id-enter-exit.ts";
import { noLinkInButtonPart } from "./code/no-link-in-button-part.ts";
import { noTransitionAll } from "./code/no-transition-all.ts";
import { noZoomLock } from "./code/no-zoom-lock.ts";
import { restrictedClasses } from "./code/restricted-classes.ts";
import { scopedImports } from "./code/scoped-imports.ts";
import { sizedNextImage } from "./code/sized-next-image.ts";
import { springTokens } from "./code/spring-tokens.ts";
import { touchActionOnDrag } from "./code/touch-action-on-drag.ts";
import { validTransitionList } from "./code/valid-transition-list.ts";

const plugin = {
  configs: {
    all: {
      rules: {
        "outtrue/concentric-radius": "error",
        "outtrue/copy-terms": "error",
        "outtrue/cross-fade-will-change": "error",
        "outtrue/dev-only-imports": "error",
        "outtrue/disable-needs-reason": "error",
        "outtrue/explicit-date-locale": "error",
        "outtrue/no-comments": "error",
        "outtrue/no-dynamic-layout": "error",
        "outtrue/no-layout-animation": "error",
        "outtrue/no-layout-id-enter-exit": "error",
        "outtrue/no-link-in-button-part": "error",
        "outtrue/no-transition-all": "error",
        "outtrue/no-zoom-lock": "error",
        "outtrue/restricted-classes": "error",
        "outtrue/scoped-imports": "error",
        "outtrue/sized-next-image": "error",
        "outtrue/spring-tokens": "error",
        "outtrue/touch-action-on-drag": "error",
        "outtrue/valid-transition-list": "error",
      },
    },
    recommended: {
      rules: {
        "outtrue/no-layout-animation": "error",
        "outtrue/no-link-in-button-part": "error",
        "outtrue/no-transition-all": "error",
        "outtrue/no-zoom-lock": "error",
        "outtrue/valid-transition-list": "error",
      },
    },
  } satisfies Record<string, { rules: Linter.RulesRecord }>,
  meta: { name: "outtrue" },
  rules: {
    "concentric-radius": concentricRadius,
    "copy-terms": copyTerms,
    "cross-fade-will-change": crossFadeWillChange,
    "dev-only-imports": devOnlyImports,
    "disable-needs-reason": disableNeedsReason,
    "explicit-date-locale": explicitDateLocale,
    "no-comments": noComments,
    "no-dynamic-layout": noDynamicLayout,
    "no-layout-animation": noLayoutAnimation,
    "no-layout-id-enter-exit": noLayoutIdEnterExit,
    "no-link-in-button-part": noLinkInButtonPart,
    "no-transition-all": noTransitionAll,
    "no-zoom-lock": noZoomLock,
    "restricted-classes": restrictedClasses,
    "scoped-imports": scopedImports,
    "sized-next-image": sizedNextImage,
    "spring-tokens": springTokens,
    "touch-action-on-drag": touchActionOnDrag,
    "valid-transition-list": validTransitionList,
  },
};

export default plugin;
