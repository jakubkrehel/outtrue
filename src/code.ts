import type { Linter } from "eslint";

import codeAll from "../configs/code-all.json" with { type: "json" };
import codeOpinionated from "../configs/code-opinionated.json" with { type: "json" };
import codeRecommended from "../configs/code-recommended.json" with { type: "json" };
import codeStrict from "../configs/code-strict.json" with { type: "json" };
import { antialiasedOnRoot } from "./code/antialiased-on-root.ts";
import { ariaLabelNeedsRole } from "./code/aria-label-needs-role.ts";
import { completeTruncation } from "./code/complete-truncation.ts";
import { concentricRadius } from "./code/concentric-radius.ts";
import { confirmationNamesAction } from "./code/confirmation-names-action.ts";
import { consistentButtonCase } from "./code/consistent-button-case.ts";
import { containOverlayScroll } from "./code/contain-overlay-scroll.ts";
import { copyTerms } from "./code/copy-terms.ts";
import { crossFadeWillChange } from "./code/cross-fade-will-change.ts";
import { darkVariantMatchesTheme } from "./code/dark-variant-matches-theme.ts";
import { descriptiveLinkText } from "./code/descriptive-link-text.ts";
import { devOnlyImports } from "./code/dev-only-imports.ts";
import { dialogNeedsName } from "./code/dialog-needs-name.ts";
import { disableNeedsReason } from "./code/disable-needs-reason.ts";
import { explicitLocale } from "./code/explicit-locale.ts";
import { fontPreloadCrossorigin } from "./code/font-preload-crossorigin.ts";
import { forcedColorsFocus } from "./code/forced-colors-focus.ts";
import { headingSizeOrder } from "./code/heading-size-order.ts";
import { imageNeedsName } from "./code/image-needs-name.ts";
import { inertWhenInvisible } from "./code/inert-when-invisible.ts";
import { input16pxOnMobile } from "./code/input-16px-on-mobile.ts";
import { inputAutocomplete } from "./code/input-autocomplete.ts";
import { keyedPresenceChildren } from "./code/keyed-presence-children.ts";
import { labelInName } from "./code/label-in-name.ts";
import { lazyMotionFeatures } from "./code/lazy-motion-features.ts";
import { linkForNavigation } from "./code/link-for-navigation.ts";
import { logicalProperties } from "./code/logical-properties.ts";
import { minHitArea } from "./code/min-hit-area.ts";
import { minmaxFrTracks } from "./code/minmax-fr-tracks.ts";
import { mutedAutoplay } from "./code/muted-autoplay.ts";
import { noComments } from "./code/no-comments.ts";
import { noDanglingLabel } from "./code/no-dangling-label.ts";
import { noDeadVariants } from "./code/no-dead-variants.ts";
import { noDisabledSubmit } from "./code/no-disabled-submit.ts";
import { noDoubleDisabled } from "./code/no-double-disabled.ts";
import { noHandBuiltPlurals } from "./code/no-hand-built-plurals.ts";
import { noHiddenFocusable } from "./code/no-hidden-focusable.ts";
import { noHiddenLiveRegion } from "./code/no-hidden-live-region.ts";
import { noLayoutAnimation } from "./code/no-layout-animation.ts";
import { noLayoutIdEnterExit } from "./code/no-layout-id-enter-exit.ts";
import { noLightSmallText } from "./code/no-light-small-text.ts";
import { noLinkInButtonPart } from "./code/no-link-in-button-part.ts";
import { noLowLevelFontSettings } from "./code/no-low-level-font-settings.ts";
import { noMeasureOnAnimated } from "./code/no-measure-on-animated.ts";
import { noNumberInputForCodes } from "./code/no-number-input-for-codes.ts";
import { noPasteBlock } from "./code/no-paste-block.ts";
import { noPlease } from "./code/no-please.ts";
import { noPressWhenDisabled } from "./code/no-press-when-disabled.ts";
import { noRedundantAriaLabel } from "./code/no-redundant-aria-label.ts";
import { noSpringBounce } from "./code/no-spring-bounce.ts";
import { noSquashedIcons } from "./code/no-squashed-icons.ts";
import { noStickyHover } from "./code/no-sticky-hover.ts";
import { noSuccessfully } from "./code/no-successfully.ts";
import { noThemeSwitchTransition } from "./code/no-theme-switch-transition.ts";
import { noTransitionAll } from "./code/no-transition-all.ts";
import { noTypedUppercase } from "./code/no-typed-uppercase.ts";
import { noWScreen } from "./code/no-w-screen.ts";
import { noZoomLock } from "./code/no-zoom-lock.ts";
import { originFromTrigger } from "./code/origin-from-trigger.ts";
import { overlayFitsViewport } from "./code/overlay-fits-viewport.ts";
import { pausableVideo } from "./code/pausable-video.ts";
import { placeholderShowsExample } from "./code/placeholder-shows-example.ts";
import { plainErrorCopy } from "./code/plain-error-copy.ts";
import { presenceInitialFalse } from "./code/presence-initial-false.ts";
import { reducedMotionGuard } from "./code/reduced-motion-guard.ts";
import { reducedMotionScroll } from "./code/reduced-motion-scroll.ts";
import { restrictedClasses } from "./code/restricted-classes.ts";
import { revealOnFocus } from "./code/reveal-on-focus.ts";
import { scopedImports } from "./code/scoped-imports.ts";
import { sizedNextImage } from "./code/sized-next-image.ts";
import { smartPunctuation } from "./code/smart-punctuation.ts";
import { springTokens } from "./code/spring-tokens.ts";
import { stableLiveRegion } from "./code/stable-live-region.ts";
import { tabularNumbers } from "./code/tabular-numbers.ts";
import { textContrast } from "./code/text-contrast.ts";
import { textWrap } from "./code/text-wrap.ts";
import { toastDuration } from "./code/toast-duration.ts";
import { touchActionOnDrag } from "./code/touch-action-on-drag.ts";
import { transitionCoversChange } from "./code/transition-covers-change.ts";
import { uniqueLayoutId } from "./code/unique-layout-id.ts";
import { uppercaseTracking } from "./code/uppercase-tracking.ts";
import { validTransitionList } from "./code/valid-transition-list.ts";
import { visibleFocus } from "./code/visible-focus.ts";
import { whileDragNeedsDrag } from "./code/while-drag-needs-drag.ts";
import { woff2Fonts } from "./code/woff2-fonts.ts";

function rulesOf(config: { rules: Record<string, unknown> }) {
  return { rules: config.rules as Linter.RulesRecord };
}

const plugin = {
  configs: {
    all: rulesOf(codeAll),
    opinionated: rulesOf(codeOpinionated),
    recommended: rulesOf(codeRecommended),
    strict: rulesOf(codeStrict),
  },
  meta: { name: "outtrue" },
  rules: {
    "antialiased-on-root": antialiasedOnRoot,
    "aria-label-needs-role": ariaLabelNeedsRole,
    "complete-truncation": completeTruncation,
    "concentric-radius": concentricRadius,
    "confirmation-names-action": confirmationNamesAction,
    "consistent-button-case": consistentButtonCase,
    "contain-overlay-scroll": containOverlayScroll,
    "copy-terms": copyTerms,
    "cross-fade-will-change": crossFadeWillChange,
    "dark-variant-matches-theme": darkVariantMatchesTheme,
    "descriptive-link-text": descriptiveLinkText,
    "dev-only-imports": devOnlyImports,
    "dialog-needs-name": dialogNeedsName,
    "disable-needs-reason": disableNeedsReason,
    "explicit-locale": explicitLocale,
    "font-preload-crossorigin": fontPreloadCrossorigin,
    "forced-colors-focus": forcedColorsFocus,
    "heading-size-order": headingSizeOrder,
    "image-needs-name": imageNeedsName,
    "inert-when-invisible": inertWhenInvisible,
    "input-16px-on-mobile": input16pxOnMobile,
    "input-autocomplete": inputAutocomplete,
    "keyed-presence-children": keyedPresenceChildren,
    "label-in-name": labelInName,
    "lazy-motion-features": lazyMotionFeatures,
    "link-for-navigation": linkForNavigation,
    "logical-properties": logicalProperties,
    "min-hit-area": minHitArea,
    "minmax-fr-tracks": minmaxFrTracks,
    "muted-autoplay": mutedAutoplay,
    "no-comments": noComments,
    "no-dangling-label": noDanglingLabel,
    "no-dead-variants": noDeadVariants,
    "no-disabled-submit": noDisabledSubmit,
    "no-double-disabled": noDoubleDisabled,
    "no-hand-built-plurals": noHandBuiltPlurals,
    "no-hidden-focusable": noHiddenFocusable,
    "no-hidden-live-region": noHiddenLiveRegion,
    "no-layout-animation": noLayoutAnimation,
    "no-layout-id-enter-exit": noLayoutIdEnterExit,
    "no-light-small-text": noLightSmallText,
    "no-link-in-button-part": noLinkInButtonPart,
    "no-low-level-font-settings": noLowLevelFontSettings,
    "no-measure-on-animated": noMeasureOnAnimated,
    "no-number-input-for-codes": noNumberInputForCodes,
    "no-paste-block": noPasteBlock,
    "no-please": noPlease,
    "no-press-when-disabled": noPressWhenDisabled,
    "no-redundant-aria-label": noRedundantAriaLabel,
    "no-spring-bounce": noSpringBounce,
    "no-squashed-icons": noSquashedIcons,
    "no-sticky-hover": noStickyHover,
    "no-successfully": noSuccessfully,
    "no-theme-switch-transition": noThemeSwitchTransition,
    "no-transition-all": noTransitionAll,
    "no-typed-uppercase": noTypedUppercase,
    "no-w-screen": noWScreen,
    "no-zoom-lock": noZoomLock,
    "origin-from-trigger": originFromTrigger,
    "overlay-fits-viewport": overlayFitsViewport,
    "pausable-video": pausableVideo,
    "placeholder-shows-example": placeholderShowsExample,
    "plain-error-copy": plainErrorCopy,
    "presence-initial-false": presenceInitialFalse,
    "reduced-motion-guard": reducedMotionGuard,
    "reduced-motion-scroll": reducedMotionScroll,
    "restricted-classes": restrictedClasses,
    "reveal-on-focus": revealOnFocus,
    "scoped-imports": scopedImports,
    "sized-next-image": sizedNextImage,
    "smart-punctuation": smartPunctuation,
    "spring-tokens": springTokens,
    "stable-live-region": stableLiveRegion,
    "tabular-numbers": tabularNumbers,
    "text-contrast": textContrast,
    "text-wrap": textWrap,
    "toast-duration": toastDuration,
    "touch-action-on-drag": touchActionOnDrag,
    "transition-covers-change": transitionCoversChange,
    "unique-layout-id": uniqueLayoutId,
    "uppercase-tracking": uppercaseTracking,
    "valid-transition-list": validTransitionList,
    "visible-focus": visibleFocus,
    "while-drag-needs-drag": whileDragNeedsDrag,
    "woff2-fonts": woff2Fonts,
  },
};

export default plugin;
