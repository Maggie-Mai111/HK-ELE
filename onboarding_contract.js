(function(root) {
  "use strict";
  const KEY = "hkele.web.first-visit-guide.v1";
  const PRIVACY_KEY = "hkele.web.local-preview.privacy.v1";
  function storageState(storage) {
    let seen = false, returning = false;
    try { seen = storage?.getItem(KEY) === "seen"; returning = !!storage?.getItem(PRIVACY_KEY); }
    catch { /* The guide remains usable without persistent storage. */ }
    return {
      seen: () => seen,
      returning,
      remember() { seen = true; try { storage?.setItem(KEY, "seen"); } catch { /* Remember for this page. */ } },
    };
  }
  function openAfterConsent(context, choice) {
    return !!context && !choice.returning && !choice.seen() && !context.hasSavedWords &&
      !context.hasLookupInput && !context.hasDraft && !context.hasPreviousText && !context.hasCheckedText;
  }
  function start(context) {
    return {useExample: !context.hasDraft && !context.hasPreviousText && !context.hasCheckedText, step: context.hasCheckedText ? "explore" : "check"};
  }
  function advance(context) {
    if (context?.view !== "check" || context.inlineWordFromText) return null;
    return context.hasCheckedText ? "explore" : "check";
  }
  function lookupStage(context) {
    if (context?.view !== "browse") return null;
    return context.lookupReady ? "lookup-results" : "lookup-search";
  }
  root.HKELE_ONBOARDING_CONTRACT = Object.freeze({KEY, storageState, openAfterConsent, start, advance, lookupStage});
})(globalThis);
