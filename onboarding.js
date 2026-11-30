(() => {
  "use strict";
  const contract = globalThis.HKELE_ONBOARDING_CONTRACT;
  const $ = selector => document.querySelector(selector);
  let storage; try { storage = globalThis.localStorage; } catch { storage = null; }
  const choice = contract.storageState(storage);
  const invitation = $("#first-visit-invitation");
  const coach = document.createElement("aside");
  coach.className = "onboarding-coach"; coach.hidden = true;
  coach.setAttribute("aria-labelledby", "onboarding-step-title");
  coach.innerHTML = '<div class="onboarding-coach-heading"><h2 id="onboarding-step-title"></h2><button type="button" data-guide-end>Skip guide</button></div><p id="onboarding-step-copy" role="status" aria-live="polite"></p><div class="onboarding-actions"><button type="button" data-guide-list hidden>Open Selected words</button></div>';
  let mode = null, target = null, scheduled = false, insertedExample = false;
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
    setHidden(invitation, Boolean(mode) || !contract.offer(current, choice, privacyBlocked));
    document.querySelectorAll('[data-start-onboarding]').forEach(button => {
      const disabled = !current?.ready;
      if(button.disabled !== disabled) button.disabled = disabled;
      setText(button, disabled ? "Loading words…" : button.dataset.startOnboarding === "lookup" ? "Try a word lookup" : "Try checking a text");
    });
    if(!mode || !current?.ready || privacyBlocked) { hideCoach(); return; }
    document.documentElement.toggleAttribute('data-onboarding-example', insertedExample && $("#text-input").value === globalThis.HKELE_TEACHER_HELP_CONTENT.example.sentence);
    const step = mode === "lookup" ? contract.lookupStage(current) : contract.advance(null, current);
    if(!step) { end(); return; }
    const modal = document.querySelector("dialog[open]");
    if(modal && !modal.classList.contains("text-word-dialog")) { hideCoach(); return; }
    let host, anchor = null, title, copy, nextTarget = null;
    if(step === "lookup-search") {
      host = $("#view-browse"); anchor = $("#browse-search-form");
      title = "Look up a word";
      copy = "Choose Search. Your spelling appears first, with related forms below.";
      nextTarget = $("#browse-search");
    } else if(step === "lookup-results" || step === "lookup-word") {
      host = step === "lookup-results" ? $("#family-search-results") : $("#word-workspace .selected-word-card");
      if (!host) return;
      anchor = step === "lookup-results" ? host.querySelector(".family-search-toolbar")?.nextSibling || null : host.firstChild;
      title = step === "lookup-results" && !current.lookupSelected ? "Open the word card" : "Keep a word";
      copy = current.lookupSelected ? "Open Selected words to use this spelling in your lesson."
        : step === "lookup-results" ? "Click the spelling to open its word card. Choose Add to keep it in Selected words."
        : "Choose Add to selected words to keep this spelling.";
      nextTarget = current.lookupSelected ? coach.querySelector("[data-guide-list]") :
        host.querySelector(step === "lookup-results" ? ".search-hit th [data-search-view]" : "[data-add-selected]:not(:disabled)");
    } else if(modal) {
      host = modal.querySelector(".word-dialog-body") || modal; anchor = host.firstChild;
      title = "2 of 3 · Explore a word";
      copy = modal.querySelector("[data-reader-owner]") ? "Choose the family that fits here, or close this box to try another word." : "Close this box to try another word, or finish the guide.";
      nextTarget = modal.querySelector("[data-reader-owner], [data-reader-close]");
    } else if(step === "check") {
      host = $("#check-compose"); anchor = host.firstChild;
      title = "1 of 3 · Check a text";
      copy = current.hasDraft ? (insertedExample && $("#text-input").value === globalThis.HKELE_TEACHER_HELP_CONTENT.example.sentence ? "Choose Check text to try this example." : "Choose Check text to explore the words in this text.") : "Paste your text, then choose Check text.";
      nextTarget = current.hasDraft ? $("#check-button") : $("#text-input");
    } else if(step === "explore") {
      host = $("#checked-reader"); anchor = host.querySelector(".reader-heading")?.nextSibling;
      const buttons = [...host.querySelectorAll("[data-reader-word]")].filter(node => current.eligibleIds.includes(node.dataset.readerWord));
      nextTarget = buttons.find(node => node.getAttribute("aria-label")?.toLowerCase() === "stressed") || buttons[0];
      title = "2 of 3 · Explore a word";
      copy = nextTarget ? (nextTarget.getAttribute("aria-label")?.toLowerCase() === "stressed" ? "Click stressed in the passage to open its word card." : "Click a word in the passage to see its teaching records.") : "No automatic matches here. You can edit the text or finish the guide.";
    } else if(step === "choose") {
      host = $("#text-word-panel:not([hidden])") || $("#word-workspace .selected-word-card");
      if(!host) { hideCoach(); return; }
      anchor = host.querySelector(".word-card-head")?.nextSibling;
      title = "3 of 3 · Choose words to teach";
      copy = "Check the word in its sentence, then choose Add to selected words to keep it for your lesson.";
      nextTarget = host.querySelector("[data-inline-add], [data-add-selected]");
    } else {
      host = $("#view-list"); anchor = host.querySelector(".page-heading")?.nextSibling;
      title = mode === "lookup" ? "Use your saved words" : "3 of 3 · Use your saved words";
      copy = "Add a teaching note, then copy your words or download Excel.";
      nextTarget = host.querySelector("#list-copy-actions button");
    }
    if(!host) { hideCoach(); return; }
    // Keep one in-flow hint. Re-rendering a word card must not orphan its guide.
    if(coach.parentElement !== host) host.insertBefore(coach, anchor);
    setText($("#onboarding-step-title"), title);
    setText($("#onboarding-step-copy"), copy);
    setText(coach.querySelector("[data-guide-end]"), step === "choose" || step === "saved" || current.lookupSelected && mode === "lookup" || modal || (step === "explore" && !nextTarget) ? "Finish guide" : "Skip guide");
    const showList = mode === "lookup" ? current.lookupSelected && (step === "lookup-results" || step === "lookup-word") : step === "choose" && current.hasSelectedWords;
    setHidden(coach.querySelector("[data-guide-list]"), !showList);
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
    const input = $(lookup ? "#browse-search" : "#text-input");
    if(insertedExample || lookup && !current.hasLookupInput) {
      const help = globalThis.HKELE_TEACHER_HELP_CONTENT;
      input.value = lookup ? help.lookupWord : help.example.sentence;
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
    if(event.target.closest("[data-guide-dismiss]")) {choice.remember();refresh();}
    if(event.target.closest("[data-guide-end]")) end(true);
    if(event.target.closest("[data-guide-list]")) document.querySelector('.nav-button[data-view="list"]').click();
  });
  document.addEventListener("keydown", event => {if(event.key === "Escape" && mode && !blocked()) end();});
  $("#browse-search").addEventListener("input", schedule);
  document.addEventListener("hkele:guide-ready", schedule);
  new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden","open","disabled","data-consent-pending","data-privacy-open","data-active-occurrence"]});
  refresh();
})();
