(function (root) {
  "use strict";
  const spacingKey = "hkele.web.workspace-spacing.v1";
  const key = value => String(value || "").normalize("NFKC").toLocaleLowerCase();
  function readSpacing(storage) {
    try { return storage?.getItem(spacingKey) === "compact" ? "compact" : "standard"; }
    catch { return "standard"; }
  }
  function rememberSpacing(storage, value) {
    const spacing = value === "compact" ? "compact" : "standard";
    try { storage?.setItem(spacingKey, spacing); } catch { /* Page preference still works. */ }
    return spacing;
  }
  function retainedOccurrence(items, current) {
    return current ? items.find(item => item.occurrence_id === current.occurrence_id && item.surface === current.surface) || null : null;
  }
  function create({state, $, esc, loadFamily, openFamily, addToList, mountPassageContext, openOccurrences, contractionDescription, inlineWordRecords}) {
    const host = $("#text-word-panel"), side = $("#text-side-column");
    let active = null, request = 0, loadedFamily = null;
    function token(item = active) {
      return [...$("#passage-words").querySelectorAll("[data-reader-word]")].find(node => node.dataset.readerWord === item?.occurrence_id);
    }
    function highlight(locate = false) {
      $("#passage-words").querySelectorAll("[data-reader-word]").forEach(node => {
        const selected = node.dataset.readerWord === active?.occurrence_id;
        node.classList.toggle("is-active-word", selected);
        if (selected) node.setAttribute("aria-current", "true"); else node.removeAttribute("aria-current");
      });
      if (locate) token()?.scrollIntoView({block:"center", behavior:"instant"});
    }
    function backToText() {
      token()?.scrollIntoView({block:"center", behavior:"instant"});
      token()?.focus({preventScroll:true});
    }
    function clear(focus = false) {
      const previous = token(); request++; active = null; loadedFamily = null;
      host.hidden = true; host.replaceChildren(); delete host.dataset.activeOccurrence;
      highlight();
      if (focus && previous?.isConnected) { previous.scrollIntoView({block:"nearest"}); previous.focus({preventScroll:true}); }
    }
    function refreshActions() {
      const button = host.querySelector("[data-inline-add]");
      if (!button || !active || !loadedFamily) return;
      const added = state.selected.some(item => item.baseword_key === loadedFamily.baseword_key && item.selected_forms.some(form => key(form) === key(active.surface)));
      button.disabled = added; button.textContent = added ? "Added" : "Add to selected words";
    }
    function open(item, {locate = false, owner = null, focus = true} = {}) {
      const ticket = ++request, text = state.checkedText;
      active = item; loadedFamily = null; state.reviewOccurrence = item;
      const owners = (item.owners || []).filter(row => !row.blocked && !row.display_blocked);
      const selectedOwner = owner || (item.status === "RESOLVED" && owners.length === 1 ? owners[0] : null);
      const expansion = contractionDescription(item);
      host.hidden = false;
      host.innerHTML = `<header class="inline-word-heading"><h2 id="inline-word-title" tabindex="-1">${esc(item.surface)}</h2><button type="button" data-inline-close aria-label="Close word information">Close</button></header>
        ${selectedOwner ? `<p class="inline-family">Word family: <strong>${esc(selectedOwner.display_family)}</strong></p>` : ""}
        ${item.status === "UNSUPPORTED" ? "" : root.HKELE_DICTIONARY_LOOKUP.link(selectedOwner?.matched_form_evidence?.form || item.surface)}
        <div data-inline-context></div>
        ${!selectedOwner ? expansion ? `<p>Full form: ${esc(expansion)}</p>` : owners.length > 1 ? `<p>Choose the family that fits this sentence.</p><div class="inline-owner-choices">${owners.map((row,index) => `<button type="button" data-inline-owner="${index}">${esc(row.display_family)}</button>`).join("")}</div>` : `<p>${item.status === "UNSUPPORTED" ? "No word entry for this part." : item.status === "BLOCKED" ? "Check the spelling or use in this sentence." : "No automatic match in this text."}</p>` : ""}
        ${selectedOwner ? '<div class="inline-main-actions"><button type="button" class="primary" data-inline-add disabled>Add to selected words</button><button type="button" data-inline-full aria-label="View full word information">Full details →</button></div>' : ""}
        ${selectedOwner ? '<div class="inline-word-records" data-inline-records><p role="status">Loading word information…</p></div>' : ""}
        <details class="inline-more"><summary>Occurrences in this text</summary><div class="inline-context-actions"><button type="button" data-inline-occurrences>View all occurrences</button><button type="button" data-inline-back>Locate in text</button></div></details>`;
      host.querySelector("[data-inline-close]").addEventListener("click", () => clear(true));
      host.querySelector("[data-inline-back]").addEventListener("click", backToText);
      host.querySelector("[data-inline-occurrences]").addEventListener("click", () => openOccurrences(item.surface));
      host.querySelectorAll("[data-inline-owner]").forEach(button => button.addEventListener("click", () => open(item, {owner:owners[Number(button.dataset.inlineOwner)]})));
      mountPassageContext(host.querySelector("[data-inline-context]"), item.surface, item);
      if (selectedOwner) {
        host.querySelector("[data-inline-full]").addEventListener("click", () => { void openFamily(selectedOwner.baseword_key, selectedOwner.matched_form_evidence?.form || item.surface, item); });
        host.querySelector("[data-inline-add]").addEventListener("click", () => {
          if (!loadedFamily) return;
          addToList(loadedFamily, item.surface, "Chosen from text"); refreshActions();
          host.querySelector("#inline-word-title").focus({preventScroll:true});
        });
        void loadFamily(selectedOwner.baseword_key, selectedOwner.matched_form_evidence?.form || item.surface).then(detail => {
          if (ticket !== request || state.checkedText !== text || active !== item) return;
          loadedFamily = detail.family;
          // Word-form fields come only from the exact returned spelling, never another family member.
          const api = root.HKELE_STATIC_API;
          const form = api.exactDisplayedForm(detail.forms, selectedOwner.matched_form_evidence?.form || item.surface);
          host.querySelector("[data-inline-records]").innerHTML = inlineWordRecords(form, detail.family);
          refreshActions();
        }).catch(() => {
          if (ticket !== request || active !== item) return;
          const records = host.querySelector("[data-inline-records]");
          if (!records) return;
          records.innerHTML = '<p role="status">Word information could not load.</p><button type="button" data-inline-retry>Try again</button>';
          records.querySelector("[data-inline-retry]").addEventListener("click", () => open(item,{owner:selectedOwner}));
        });
      }
      highlight(locate);
      if (focus) {
        side.scrollTop = 0;
        if (!root.matchMedia("(min-width: 1180px)").matches) host.scrollIntoView({block:"start",behavior:"instant"});
        host.querySelector("#inline-word-title").focus({preventScroll:true});
      }
      // The guide observes this after all controls have been mounted.
      host.dataset.activeOccurrence = item.occurrence_id;
    }
    host.addEventListener("keydown", event => { if (event.key === "Escape" && !document.querySelector("dialog[open]")) { event.preventDefault(); clear(true); } });
    let storage; try { storage = root.localStorage; } catch { /* Browser storage may be denied. */ }
    $("#workspace-spacing").value = "compact";
    $("#view-check").dataset.spacing = "compact";
    $("#workspace-spacing").addEventListener("change", event => { $("#view-check").dataset.spacing = rememberSpacing(storage,event.target.value); });
    function headerOffset() { document.documentElement.style.setProperty("--reader-header-offset", `${Math.ceil($(".site-header").getBoundingClientRect().height) + 12}px`); }
    const observer = new ResizeObserver(headerOffset); observer.observe($(".site-header")); headerOffset();
    return {open, clear, highlight, refreshActions, current:() => active, hasActiveWord:() => !host.hidden && !!active};
  }
  root.HKELE_TEXT_WORD_PANEL = Object.freeze({spacingKey, readSpacing, rememberSpacing, retainedOccurrence, create});
})(globalThis);
