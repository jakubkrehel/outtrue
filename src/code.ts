import type { Linter } from "eslint";

import { antialiasedOnRoot } from "./code/antialiased-on-root.ts";
import { ariaLabelNeedsRole } from "./code/aria-label-needs-role.ts";
import { completeTruncation } from "./code/complete-truncation.ts";
import { concentricRadius } from "./code/concentric-radius.ts";
import { copyTerms } from "./code/copy-terms.ts";
import { crossFadeWillChange } from "./code/cross-fade-will-change.ts";
import { descriptiveLinkText } from "./code/descriptive-link-text.ts";
import { devOnlyImports } from "./code/dev-only-imports.ts";
import { dialogNeedsName } from "./code/dialog-needs-name.ts";
import { disableNeedsReason } from "./code/disable-needs-reason.ts";
import { explicitDateLocale } from "./code/explicit-date-locale.ts";
import { fontPreloadCrossorigin } from "./code/font-preload-crossorigin.ts";
import { input16pxOnMobile } from "./code/input-16px-on-mobile.ts";
import { inputAutocomplete } from "./code/input-autocomplete.ts";
import { keyedPresenceChildren } from "./code/keyed-presence-children.ts";
import { labelContainsText } from "./code/label-contains-text.ts";
import { lazyMotionFeatures } from "./code/lazy-motion-features.ts";
import { logicalProperties } from "./code/logical-properties.ts";
import { minHitArea } from "./code/min-hit-area.ts";
import { mutedAutoplay } from "./code/muted-autoplay.ts";
import { noComments } from "./code/no-comments.ts";
import { noDeadVariants } from "./code/no-dead-variants.ts";
import { noDisabledSubmit } from "./code/no-disabled-submit.ts";
import { noDoubleDisabled } from "./code/no-double-disabled.ts";
import { noHiddenLiveRegion } from "./code/no-hidden-live-region.ts";
import { noLayoutIdEnterExit } from "./code/no-layout-id-enter-exit.ts";
import { noLinkInButtonPart } from "./code/no-link-in-button-part.ts";
import { noLowLevelFontSettings } from "./code/no-low-level-font-settings.ts";
import { noMeasureOnAnimated } from "./code/no-measure-on-animated.ts";
import { noNumberInputForCodes } from "./code/no-number-input-for-codes.ts";
import { noPasteBlock } from "./code/no-paste-block.ts";
import { noThemeSwitchTransition } from "./code/no-theme-switch-transition.ts";
import { noTransitionAll } from "./code/no-transition-all.ts";
import { noTypedUppercase } from "./code/no-typed-uppercase.ts";
import { noWScreen } from "./code/no-w-screen.ts";
import { noZoomLock } from "./code/no-zoom-lock.ts";
import { originFromTrigger } from "./code/origin-from-trigger.ts";
import { restrictedClasses } from "./code/restricted-classes.ts";
import { scopedImports } from "./code/scoped-imports.ts";
import { sizedNextImage } from "./code/sized-next-image.ts";
import { smartPunctuation } from "./code/smart-punctuation.ts";
import { springTokens } from "./code/spring-tokens.ts";
import { stableLiveRegion } from "./code/stable-live-region.ts";
import { tabularNumbers } from "./code/tabular-numbers.ts";
import { textWrap } from "./code/text-wrap.ts";
import { touchActionOnDrag } from "./code/touch-action-on-drag.ts";
import { transitionCoversChange } from "./code/transition-covers-change.ts";
import { uniqueLayoutId } from "./code/unique-layout-id.ts";
import { validTransitionList } from "./code/valid-transition-list.ts";
import { whileDragNeedsDrag } from "./code/while-drag-needs-drag.ts";
import { woff2Fonts } from "./code/woff2-fonts.ts";

const plugin = {
  configs: {
    all: {
      rules: {
        "outtrue/antialiased-on-root": "error",
        "outtrue/aria-label-needs-role": "error",
        "outtrue/complete-truncation": "error",
        "outtrue/concentric-radius": "error",
        "outtrue/copy-terms": "error",
        "outtrue/cross-fade-will-change": "error",
        "outtrue/descriptive-link-text": "error",
        "outtrue/dev-only-imports": "error",
        "outtrue/dialog-needs-name": "error",
        "outtrue/disable-needs-reason": "error",
        "outtrue/explicit-date-locale": "error",
        "outtrue/font-preload-crossorigin": "error",
        "outtrue/input-16px-on-mobile": "error",
        "outtrue/input-autocomplete": "error",
        "outtrue/keyed-presence-children": "error",
        "outtrue/label-contains-text": "error",
        "outtrue/lazy-motion-features": "error",
        "outtrue/logical-properties": "error",
        "outtrue/min-hit-area": "error",
        "outtrue/muted-autoplay": "error",
        "outtrue/no-comments": "error",
        "outtrue/no-dead-variants": "error",
        "outtrue/no-disabled-submit": "error",
        "outtrue/no-double-disabled": "error",
        "outtrue/no-hidden-live-region": "error",
        "outtrue/no-layout-id-enter-exit": "error",
        "outtrue/no-link-in-button-part": "error",
        "outtrue/no-low-level-font-settings": "error",
        "outtrue/no-measure-on-animated": "error",
        "outtrue/no-number-input-for-codes": "error",
        "outtrue/no-paste-block": "error",
        "outtrue/no-theme-switch-transition": "error",
        "outtrue/no-transition-all": "error",
        "outtrue/no-typed-uppercase": "error",
        "outtrue/no-w-screen": "error",
        "outtrue/no-zoom-lock": "error",
        "outtrue/origin-from-trigger": "error",
        "outtrue/restricted-classes": "error",
        "outtrue/scoped-imports": "error",
        "outtrue/sized-next-image": "error",
        "outtrue/smart-punctuation": "error",
        "outtrue/spring-tokens": "error",
        "outtrue/stable-live-region": "error",
        "outtrue/tabular-numbers": "error",
        "outtrue/text-wrap": "error",
        "outtrue/touch-action-on-drag": "error",
        "outtrue/transition-covers-change": "error",
        "outtrue/unique-layout-id": "error",
        "outtrue/valid-transition-list": "error",
        "outtrue/while-drag-needs-drag": "error",
        "outtrue/woff2-fonts": "error",
      },
    },
    recommended: {
      rules: {
        "outtrue/aria-label-needs-role": "error",
        "outtrue/complete-truncation": "error",
        "outtrue/dialog-needs-name": "error",
        "outtrue/font-preload-crossorigin": "error",
        "outtrue/keyed-presence-children": "error",
        "outtrue/lazy-motion-features": "error",
        "outtrue/muted-autoplay": "error",
        "outtrue/no-dead-variants": "error",
        "outtrue/no-double-disabled": "error",
        "outtrue/no-hidden-live-region": "error",
        "outtrue/no-link-in-button-part": "error",
        "outtrue/no-measure-on-animated": "error",
        "outtrue/no-number-input-for-codes": "error",
        "outtrue/no-paste-block": "error",
        "outtrue/no-transition-all": "error",
        "outtrue/no-zoom-lock": "error",
        "outtrue/unique-layout-id": "error",
        "outtrue/valid-transition-list": "error",
        "outtrue/while-drag-needs-drag": "error",
      },
    },
    strict: {
      rules: {
        "outtrue/antialiased-on-root": "error",
        "outtrue/descriptive-link-text": "error",
        "outtrue/input-16px-on-mobile": "error",
        "outtrue/input-autocomplete": "error",
        "outtrue/logical-properties": "error",
        "outtrue/min-hit-area": "error",
        "outtrue/stable-live-region": "error",
      },
    },
  } satisfies Record<string, { rules: Linter.RulesRecord }>,
  meta: { name: "outtrue" },
  rules: {
    "antialiased-on-root": antialiasedOnRoot,
    "aria-label-needs-role": ariaLabelNeedsRole,
    "complete-truncation": completeTruncation,
    "concentric-radius": concentricRadius,
    "copy-terms": copyTerms,
    "cross-fade-will-change": crossFadeWillChange,
    "descriptive-link-text": descriptiveLinkText,
    "dev-only-imports": devOnlyImports,
    "dialog-needs-name": dialogNeedsName,
    "disable-needs-reason": disableNeedsReason,
    "explicit-date-locale": explicitDateLocale,
    "font-preload-crossorigin": fontPreloadCrossorigin,
    "input-16px-on-mobile": input16pxOnMobile,
    "input-autocomplete": inputAutocomplete,
    "keyed-presence-children": keyedPresenceChildren,
    "label-contains-text": labelContainsText,
    "lazy-motion-features": lazyMotionFeatures,
    "logical-properties": logicalProperties,
    "min-hit-area": minHitArea,
    "muted-autoplay": mutedAutoplay,
    "no-comments": noComments,
    "no-dead-variants": noDeadVariants,
    "no-disabled-submit": noDisabledSubmit,
    "no-double-disabled": noDoubleDisabled,
    "no-hidden-live-region": noHiddenLiveRegion,
    "no-layout-id-enter-exit": noLayoutIdEnterExit,
    "no-link-in-button-part": noLinkInButtonPart,
    "no-low-level-font-settings": noLowLevelFontSettings,
    "no-measure-on-animated": noMeasureOnAnimated,
    "no-number-input-for-codes": noNumberInputForCodes,
    "no-paste-block": noPasteBlock,
    "no-theme-switch-transition": noThemeSwitchTransition,
    "no-transition-all": noTransitionAll,
    "no-typed-uppercase": noTypedUppercase,
    "no-w-screen": noWScreen,
    "no-zoom-lock": noZoomLock,
    "origin-from-trigger": originFromTrigger,
    "restricted-classes": restrictedClasses,
    "scoped-imports": scopedImports,
    "sized-next-image": sizedNextImage,
    "smart-punctuation": smartPunctuation,
    "spring-tokens": springTokens,
    "stable-live-region": stableLiveRegion,
    "tabular-numbers": tabularNumbers,
    "text-wrap": textWrap,
    "touch-action-on-drag": touchActionOnDrag,
    "transition-covers-change": transitionCoversChange,
    "unique-layout-id": uniqueLayoutId,
    "valid-transition-list": validTransitionList,
    "while-drag-needs-drag": whileDragNeedsDrag,
    "woff2-fonts": woff2Fonts,
  },
};

export default plugin;
