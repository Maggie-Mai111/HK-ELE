(() => {
  "use strict";
  const contract = globalThis.HKELE_ONBOARDING_CONTRACT;
  const $ = selector => document.querySelector(selector);
  let storage; try { storage = globalThis.localStorage; } catch { storage = null; }
  const choice = contract.storageState(storage);
  const coach = document.createElement("aside");
  coach.className = "onboarding-coach"; coach.hidden = true;
  coach.setAttribute("aria-labelledby", "onboarding-step-title");
  coach.innerHTML = '<div class="onboarding-coach-heading"><h2 id="onboarding-step-title"></h2><button type="button" data-guide-end>Skip guide</button></div><p id="onboarding-step-copy" role="status" aria-live="polite"></p>';
  let mode = null, target = null, scheduled = false, insertedExample = false, exampleText = "";
  const context = () => globalThis.HKELE_WEB_GUIDE_CONTEXT?.read();
  const blocked = () => document.documentElement.hasAttribute("data-consent-pending") || document.documentElement.hasAttribute("data-privacy-open");
  const setText = (node, text) => { if(node.textContent !== text) node.textContent = text; };
  const setHidden = (node, value) => { if(node.hidden !== value) node.hidden = value; };
  function setTarget(node) {
    if (target === node) return;
    target?.classList.remove("onboarding-target"); target = node;
    target?.classList.add("onboarding-target");
  }
  function hideCoach() {
    setHidden(coach, true); delete document.documentElement.dataset.onboardingStep;
    document.documentElement.removeAttribute('data-onboarding-example');
    setTarget(null);
  }
  function end(focus = false) {
    const returnTarget = target;
    mode = null; hideCoach(); choice.remember();
    if(focus && returnTarget?.isConnected) returnTarget.focus({preventScroll:true});
  }
  function refresh() {
    scheduled = false;
    const current = context(), privacyBlocked = blocked();
    const canTrySample = contract.start(current ?? {}).useExample;
    document.querySelectorAll('[data-start-onboarding]').forEach(button => {
      const disabled = !current?.ready;
      if(button.disabled !== disabled) button.disabled = disabled;
      const label = button.dataset.startOnboarding === "lookup"
        ? (current?.hasLookupInput ? "Close guide and return to my search" : "Close guide and try a word lookup")
        : (canTrySample ? "Close guide and try this passage" : "Close guide and return to my text");
      setText(button, disabled ? "Loading words…" : label);
      if (button.dataset.startOnboarding === "text") {
        const hint = document.getElementById("guide-practice-hint");
        if (hint) setText(hint, disabled ? "" : (canTrySample ? "Fill the empty text box with this example." : "Return to your text without replacing it."));
      }
    });
    if(!mode || !current?.ready || privacyBlocked) { hideCoach(); return; }
    document.documentElement.toggleAttribute('data-onboarding-example', insertedExample && $("#text-input").value === exampleText);
    const step = mode === "lookup" ? contract.lookupStage(current) : contract.advance(current);
    if(!step) { end(); return; }
    const modal = document.querySelector("dialog[open]");
    if(modal && !modal.classList.contains("text-word-dialog")) { hideCoach(); return; }
    let host, anchor = null, title, copy, nextTarget = null;
    if(step === "lookup-search") {
      host = $("#view-browse"); anchor = $("#browse-search-form");
      title = "Look up a word";
      copy = "Choose Search. Your word appears first, with related word forms below.";
      nextTarget = $("#browse-search");
    } else if(step === "lookup-results") {
      host = $("#family-search-results");
      anchor = host.querySelector(".family-search-toolbar")?.nextSibling || null;
      title = "Open the word card";
      copy = "Click the word or View to read its detailed information.";
      nextTarget = host.querySelector(".search-hit th [data-search-view]");
    } else if(modal) {
      host = modal.querySelector(".word-dialog-body") || modal; anchor = host.firstChild;
      title = "Explore a word";
      copy = modal.querySelector("[data-reader-owner]") ? "Choose the family that fits here, or close this box to try another word." : "Close this box to try another word, or finish the guide.";
      nextTarget = modal.querySelector("[data-reader-owner], [data-reader-close]");
    } else if(step === "check") {
      host = $("#check-compose"); anchor = host.firstChild;
      title = "Check a text";
      copy = current.hasDraft ? (insertedExample && $("#text-input").value === exampleText ? "Choose Check text to try this example." : "Choose Check text to explore the words in this text.") : "Paste your text, then choose Check text.";
      nextTarget = current.hasDraft ? $("#check-button") : $("#text-input");
    } else if(step === "explore") {
      host = $("#checked-reader"); anchor = host.querySelector(".reader-heading")?.nextSibling;
      const buttons = [...host.querySelectorAll("[data-reader-word]")].filter(node => current.eligibleIds.includes(node.dataset.readerWord));
      nextTarget = buttons.find(node => node.getAttribute("aria-label")?.toLowerCase() === "stressed") || buttons[0];
      title = "Explore a word";
      copy = nextTarget ? (nextTarget.getAttribute("aria-label")?.toLowerCase() === "stressed" ? "Click stressed in the passage to open its word card." : "Click a word in the passage to see its teaching records.") : "No automatic matches here. You can edit the text or finish the guide.";
    }
    if(!host) { hideCoach(); return; }
    // Keep one in-flow hint. Re-rendering a word card must not orphan its guide.
    if(coach.parentElement !== host) host.insertBefore(coach, anchor);
    setText($("#onboarding-step-title"), title);
    setText($("#onboarding-step-copy"), copy);
    setText(coach.querySelector("[data-guide-end]"), modal || (step === "explore" && !nextTarget) ? "Finish guide" : "Skip guide");
    setHidden(coach, false); document.documentElement.dataset.onboardingStep = step;
    setTarget(nextTarget);
  }
  function schedule() {
    if(scheduled) return; scheduled = true; queueMicrotask(refresh);
  }
  function start(nextMode) {
    if(blocked()) return;
    const current = context(); if(!current?.ready) return;
    choice.remember();
    document.querySelector(".teacher-help-dialog[open]")?.close();
    mode = nextMode;
    insertedExample = mode === "text" && contract.start(current).useExample;
    const lookup = mode === "lookup";
    const guide = globalThis.HKELE_VISUAL_GUIDE;
    exampleText = guide.check.passage;
    const input = $(lookup ? "#browse-search" : "#text-input");
    if(insertedExample || lookup && !current.hasLookupInput) {
      input.value = lookup ? guide.browse.lookupWord : exampleText;
      input.dispatchEvent(new Event("input", {bubbles:true}));
    }
    $(lookup ? '.nav-button[data-view="browse"]' : '.nav-button[data-view="check"]').click();
    refresh();
    requestAnimationFrame(() => {
      if(!mode || blocked() || coach.hidden) return;
      coach.style.scrollMarginTop = (Math.ceil($(".site-header").getBoundingClientRect().height) + 12) + "px";
      coach.scrollIntoView({block:"nearest",behavior:"instant"});
      (target?.matches("input, button") ? target : input)?.focus({preventScroll:true});
    });
  }
  document.addEventListener("click", event => {
    const starter = event.target.closest("[data-start-onboarding]");
    if(starter) start(starter.dataset.startOnboarding);
    if(event.target.closest("[data-guide-end]")) end(true);
  });
  document.addEventListener("keydown", event => {if(event.key === "Escape" && mode && !blocked()) end();});
  $("#browse-search").addEventListener("input", schedule);
  document.addEventListener("hkele:guide-ready", schedule);
  document.addEventListener("hkele:consent-accepted", () => {
    if (!contract.openAfterConsent(context(), choice) || blocked()) return;
    if (context()?.view !== "home") $('.site-header .nav-button[data-view="home"]').click();
    requestAnimationFrame(() => {
      if (context()?.view === "home" && !blocked() && !choice.seen()) {
        document.dispatchEvent(new Event("hkele:open-welcome-guide"));
      }
    });
  });
  document.addEventListener("hkele:welcome-guide-opened", () => choice.remember());
  new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden","open","disabled","data-consent-pending","data-privacy-open","data-active-occurrence"]});
  refresh();
})();
