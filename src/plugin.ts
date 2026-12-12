import type { Linter } from "eslint";

import all from "../configs/all.json" with { type: "json" };
import opinionated from "../configs/opinionated.json" with { type: "json" };
import recommended from "../configs/recommended.json" with { type: "json" };
import strict from "../configs/strict.json" with { type: "json" };
import { antialiasedOnRoot } from "./code/antialiased-on-root.ts";
import { ariaLabelNeedsRole } from "./code/aria-label-needs-role.ts";
import { completeTruncation } from "./code/complete-truncation.ts";
import { concentricRadius } from "./code/concentric-radius.ts";
import { containOverlayScroll } from "./code/contain-overlay-scroll.ts";
import { crossFadeWillChange } from "./code/cross-fade-will-change.ts";
import { darkVariantMatchesTheme } from "./code/dark-variant-matches-theme.ts";
import { descriptiveLinkText } from "./code/descriptive-link-text.ts";
import { devOnlyImports } from "./code/dev-only-imports.ts";
import { dialogNeedsName } from "./code/dialog-needs-name.ts";
import { disableNeedsReason } from "./code/disable-needs-reason.ts";
import { fontPreloadCrossorigin } from "./code/font-preload-crossorigin.ts";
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
import { noHiddenFocusable } from "./code/no-hidden-focusable.ts";
import { noHiddenLiveRegion } from "./code/no-hidden-live-region.ts";
import { noLayoutAnimation } from "./code/no-layout-animation.ts";
import { noLayoutIdEnterExit } from "./code/no-layout-id-enter-exit.ts";
import { noLinkInButtonPart } from "./code/no-link-in-button-part.ts";
import { noLowLevelFontSettings } from "./code/no-low-level-font-settings.ts";
import { noMeasureOnAnimated } from "./code/no-measure-on-animated.ts";
import { noNumberInputForCodes } from "./code/no-number-input-for-codes.ts";
import { noPasteBlock } from "./code/no-paste-block.ts";
import { noPressWhenDisabled } from "./code/no-press-when-disabled.ts";
import { noRedundantAriaLabel } from "./code/no-redundant-aria-label.ts";
import { noSquashedIcons } from "./code/no-squashed-icons.ts";
import { noStickyHover } from "./code/no-sticky-hover.ts";
import { noThemeSwitchTransition } from "./code/no-theme-switch-transition.ts";
import { noTransitionAll } from "./code/no-transition-all.ts";
import { noWScreen } from "./code/no-w-screen.ts";
import { noZoomLock } from "./code/no-zoom-lock.ts";
import { originFromTrigger } from "./code/origin-from-trigger.ts";
import { overlayFitsViewport } from "./code/overlay-fits-viewport.ts";
import { pausableVideo } from "./code/pausable-video.ts";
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
import { touchActionOnDrag } from "./code/touch-action-on-drag.ts";
import { transitionCoversChange } from "./code/transition-covers-change.ts";
import { uniqueLayoutId } from "./code/unique-layout-id.ts";
import { uppercaseTracking } from "./code/uppercase-tracking.ts";
import { validTransitionList } from "./code/valid-transition-list.ts";
import { visibleFocus } from "./code/visible-focus.ts";
import { whileDragNeedsDrag } from "./code/while-drag-needs-drag.ts";
import { woff2Fonts } from "./code/woff2-fonts.ts";
import { classNamePassthrough } from "./rules/classname-passthrough.ts";
import { closedVariants } from "./rules/closed-variants.ts";
import { completeComposition } from "./rules/complete-composition.ts";
import { iconButtonLabel } from "./rules/icon-button-label.ts";
import { indexInSync } from "./rules/index-in-sync.ts";
import { knownTokens } from "./rules/known-tokens.ts";
import { layoutOnlyClassName } from "./rules/layout-only-classname.ts";
import { noBooleanVariants } from "./rules/no-boolean-variants.ts";
import { noCrossSurfaceImports } from "./rules/no-cross-surface-imports.ts";
import { noDeprecated } from "./rules/no-deprecated.ts";
import { noDuplicatePrimitives } from "./rules/no-duplicate-primitives.ts";
import { noImportant } from "./rules/no-important.ts";
import { noInlineStyle } from "./rules/no-inline-style.ts";
import { noRawValues } from "./rules/no-raw-values.ts";
import { noReachInSelectors } from "./rules/no-reach-in-selectors.ts";
import { noRebuiltPrimitives } from "./rules/no-rebuilt-primitives.ts";
import { noTemplateClassname } from "./rules/no-template-classname.ts";
import { noThemeOverrides } from "./rules/no-theme-overrides.ts";
import { oneWayImports } from "./rules/one-way-imports.ts";
import { preferShorthand } from "./rules/prefer-shorthand.ts";
import { primitiveNaming } from "./rules/primitive-naming.ts";
import { semanticTokensOnly } from "./rules/semantic-tokens-only.ts";
import { wrappedLibraries } from "./rules/wrapped-libraries.ts";

function rulesOf(config: { rules: Record<string, unknown> }) {
  return { rules: config.rules as Linter.RulesRecord };
}

const plugin = {
  configs: {
    recommended: rulesOf(recommended),
    strict: rulesOf(strict),
    opinionated: rulesOf(opinionated),
    all: rulesOf(all),
  },
  meta: { name: "outtrue" },
  rules: {
    "antialiased-on-root": antialiasedOnRoot,
    "aria-label-needs-role": ariaLabelNeedsRole,
    "classname-passthrough": classNamePassthrough,
    "closed-variants": closedVariants,
    "complete-composition": completeComposition,
    "complete-truncation": completeTruncation,
    "concentric-radius": concentricRadius,
    "contain-overlay-scroll": containOverlayScroll,
    "cross-fade-will-change": crossFadeWillChange,
    "dark-variant-matches-theme": darkVariantMatchesTheme,
    "descriptive-link-text": descriptiveLinkText,
    "dev-only-imports": devOnlyImports,
    "dialog-needs-name": dialogNeedsName,
    "disable-needs-reason": disableNeedsReason,
    "font-preload-crossorigin": fontPreloadCrossorigin,
    "icon-button-label": iconButtonLabel,
    "image-needs-name": imageNeedsName,
    "index-in-sync": indexInSync,
    "inert-when-invisible": inertWhenInvisible,
    "input-16px-on-mobile": input16pxOnMobile,
    "input-autocomplete": inputAutocomplete,
    "keyed-presence-children": keyedPresenceChildren,
    "known-tokens": knownTokens,
    "label-in-name": labelInName,
    "layout-only-classname": layoutOnlyClassName,
    "lazy-motion-features": lazyMotionFeatures,
    "link-for-navigation": linkForNavigation,
    "logical-properties": logicalProperties,
    "min-hit-area": minHitArea,
    "minmax-fr-tracks": minmaxFrTracks,
    "muted-autoplay": mutedAutoplay,
    "no-boolean-variants": noBooleanVariants,
    "no-comments": noComments,
    "no-cross-surface-imports": noCrossSurfaceImports,
    "no-dangling-label": noDanglingLabel,
    "no-dead-variants": noDeadVariants,
    "no-deprecated": noDeprecated,
    "no-disabled-submit": noDisabledSubmit,
    "no-double-disabled": noDoubleDisabled,
    "no-duplicate-primitives": noDuplicatePrimitives,
    "no-hidden-focusable": noHiddenFocusable,
    "no-hidden-live-region": noHiddenLiveRegion,
    "no-important": noImportant,
    "no-inline-style": noInlineStyle,
    "no-layout-animation": noLayoutAnimation,
    "no-layout-id-enter-exit": noLayoutIdEnterExit,
    "no-link-in-button-part": noLinkInButtonPart,
    "no-low-level-font-settings": noLowLevelFontSettings,
    "no-measure-on-animated": noMeasureOnAnimated,
    "no-number-input-for-codes": noNumberInputForCodes,
    "no-paste-block": noPasteBlock,
    "no-press-when-disabled": noPressWhenDisabled,
    "no-raw-values": noRawValues,
    "no-reach-in-selectors": noReachInSelectors,
    "no-rebuilt-primitives": noRebuiltPrimitives,
    "no-redundant-aria-label": noRedundantAriaLabel,
    "no-squashed-icons": noSquashedIcons,
    "no-sticky-hover": noStickyHover,
    "no-template-classname": noTemplateClassname,
    "no-theme-overrides": noThemeOverrides,
    "no-theme-switch-transition": noThemeSwitchTransition,
    "no-transition-all": noTransitionAll,
    "no-w-screen": noWScreen,
    "no-zoom-lock": noZoomLock,
    "one-way-imports": oneWayImports,
    "origin-from-trigger": originFromTrigger,
    "overlay-fits-viewport": overlayFitsViewport,
    "pausable-video": pausableVideo,
    "prefer-shorthand": preferShorthand,
    "primitive-naming": primitiveNaming,
    "reduced-motion-guard": reducedMotionGuard,
    "reduced-motion-scroll": reducedMotionScroll,
    "restricted-classes": restrictedClasses,
    "reveal-on-focus": revealOnFocus,
    "scoped-imports": scopedImports,
    "semantic-tokens-only": semanticTokensOnly,
    "sized-next-image": sizedNextImage,
    "smart-punctuation": smartPunctuation,
    "spring-tokens": springTokens,
    "stable-live-region": stableLiveRegion,
    "tabular-numbers": tabularNumbers,
    "text-contrast": textContrast,
    "text-wrap": textWrap,
    "touch-action-on-drag": touchActionOnDrag,
    "transition-covers-change": transitionCoversChange,
    "unique-layout-id": uniqueLayoutId,
    "uppercase-tracking": uppercaseTracking,
    "valid-transition-list": validTransitionList,
    "visible-focus": visibleFocus,
    "while-drag-needs-drag": whileDragNeedsDrag,
    "woff2-fonts": woff2Fonts,
    "wrapped-libraries": wrappedLibraries,
  },
};

export { withBaseline } from "./lib/baseline.ts";

export default plugin;
