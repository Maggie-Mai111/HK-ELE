(() => {
  "use strict";

  const config = window.HKELE_AI_PUBLIC_CONFIG;
  const contract = window.HKELE_AI_FILTER_CONTRACT;
  const panel = document.querySelector("#ai-filter-panel");
  if (!panel) return;
  panel.hidden = false;

  // Keep the entry discoverable even when this build cannot send AI requests.
  if (!config?.configured || !contract) {
    const toggle = panel.querySelector("#ai-filter-toggle");
    const body = panel.querySelector("#ai-filter-body");
    body.innerHTML = '<p role="status">AI search is temporarily unavailable here. You can still search for a word above.</p>';
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.querySelector(".ai-toggle-label").textContent = expanded ? "Close −" : "Open +";
      body.hidden = !expanded;
    });
    return;
  }

  const $ = selector => panel.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>'"]/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[character]));
  const toggle = $("#ai-filter-toggle");
  const body = $("#ai-filter-body");
  const input = $("#ai-filter-query");
  const previewButton = $("#ai-filter-preview-button");
  const editButton = $("#ai-filter-edit-button");
  const confirmButton = $("#ai-filter-confirm-button");
  const preview = $("#ai-filter-preview");
  const summary = $("#ai-filter-summary");
  const conditions = $("#ai-filter-conditions");
  const message = $("#ai-filter-message");
  const turnstileMessage = $("#ai-turnstile-message");
  const turnstileHost = $("#ai-turnstile");
  const networkNote = $("#ai-network-note");
  const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
  const active = document.querySelector("#ai-active-summary");
  const activeTitle = document.querySelector("#ai-active-title");
  const activeConditions = document.querySelector("#ai-active-conditions");
  const activeEdit = document.querySelector("#ai-active-edit");
  const activeClear = document.querySelector("#ai-active-clear");
  let interpretation = null;
  let turnstileToken = null;
  let widgetId = null;
  let busy = false;
  let fixturePromise = null;
  let pendingRequest = null;
  const selectedScope = () => document.querySelector(".scope.active")?.dataset.scope || "full";
  const selectedView = () => window.HKELE_WORD_VIEW?.get() || "all";

  function setExpanded(expanded) {
    toggle.setAttribute("aria-expanded", String(expanded));
    body.hidden = !expanded;
    toggle.querySelector(".ai-toggle-label").textContent = expanded ? "Close −" : "Open +";
    if (expanded) {
      void prepareProtection();
      setTimeout(() => input.focus(), 0);
    }
  }

  function setBusy(value) {
    busy = value;
    input.disabled = value;
    previewButton.disabled = !isOnline() || value || !input.value.trim() || (!config.fixtureMode && !turnstileToken && !window.HKELE_AI_REQUEST_GUARD.retired(input.value));
    editButton.disabled = value;
    confirmButton.disabled = value;
    previewButton.textContent = value ? "Preparing search…" : "Review search";
  }

  function setMessage(text, kind = "") {
    message.textContent = text;
    message.className = `ai-message${kind ? ` ${kind}` : ""}${text ? "" : " hidden"}`;
  }

  function clearPreview() {
    interpretation = null;
    preview.hidden = true;
    summary.textContent = "";
    summary.hidden = true;
    conditions.innerHTML = "";
    conditions.hidden = true;
    confirmButton.hidden = true;
    editButton.hidden = true;
  }

  function displayConditions(filters, scope) {
    return contract.describeConditions(filters, scope).map(text => text
      .replace(/^Scope: Full database$/, "Search in: All entries")
      .replace(/^Scope: /, "Search in: ")
      .replace(/ or lower priority$/, " or greater")
      .replace(/^Sort: overall$/, "Sort: Overall family rank")
      .replace(/^Sort: hk$/, "Sort: HK family rank")
      .replace(/^Sort: az$/, "Sort: A–Z")
      .replace(/^Grade: /, "First seen in HK English textbooks: ")
      .replace(/^External level: /, "US grade reference: ")
      .replace(/^CPB 100: /, "CPB100 sight words: ")
      .replace(/^Result limit: /, "Show up to: "));
  }

  function renderInterpretation(result) {
    result = contract.teacherResult(result, contract.teacherScope(input.value, selectedScope(), result));
    interpretation = result;
    const ready = result.status === "ready" && Boolean(result.filters);
    const items = ready ? displayConditions(result.filters, result.teacherScope) : [];
    if (ready) items.splice(1, 0, `Vocabulary set: ${selectedView() === "familiar" ? "Familiar forms" : "All word forms"}`);
    conditions.innerHTML = items.map(item => `<li>${esc(item)}</li>`).join("");
    conditions.hidden = items.length === 0;
    const notes = result.warnings
      .filter(text => !/^No filters? (?:was|were) applied\.?$/i.test(text))
      .map(text => text.replace(/\bregistered\s+/gi, ""));
    if (ready && result.filters.semanticQuery) notes.unshift("AI suggests possible matches. HK-ELE will check the word records.");
    if (result.status === "needs_clarification") notes.unshift(result.summary, result.clarifyingQuestion || "Which words would you like to find?");
    if (result.status === "unsupported") notes.unshift(result.summary || "We can't search for that information yet. Try one of the examples.");
    summary.textContent = notes.join(" ");
    summary.hidden = notes.length === 0;
    confirmButton.hidden = !ready;
    editButton.hidden = false;
    preview.hidden = false;
    setMessage("");
  }

  function uuidV4() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }

  function anonymousSessionId() {
    const key = "hkele-ai-anonymous-session-v1";
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const value = uuidV4();
    sessionStorage.setItem(key, value);
    return value;
  }

  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    return new Promise((resolve, reject) => {
      const id = "hkele-cloudflare-turnstile";
      const existing = document.getElementById(id);
      const script = existing || document.createElement("script");
      const finish = () => window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile unavailable"));
      script.addEventListener("load", finish, {once: true});
      script.addEventListener("error", () => { script.remove(); reject(new Error("Turnstile unavailable")); }, {once: true});
      if (!existing) {
        script.id = id;
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
    });
  }

  async function prepareProtection() {
    if (!isOnline()) return;
    if (config.fixtureMode) {
      turnstileToken = "local-fixture-token";
      turnstileMessage.textContent = "";
      setBusy(false);
      return;
    }
    if (!config.configured || !config.endpoint || !config.turnstileSiteKey) {
      turnstileMessage.textContent = "";
      setBusy(false);
      return;
    }
    try {
      const api = await loadTurnstile();
      if (!isOnline()) return;
      if (widgetId) return;
      widgetId = api.render(turnstileHost, {
        sitekey: config.turnstileSiteKey,
        action: "ai_filter",
        callback: token => { if (!isOnline()) return; turnstileToken = token; turnstileMessage.textContent = ""; setBusy(busy); },
        "error-callback": () => { turnstileToken = null; turnstileMessage.textContent = isOnline() ? "Please try the verification again, or use the word search." : ""; setBusy(busy); },
        "expired-callback": () => { turnstileToken = null; turnstileMessage.textContent = isOnline() ? "Please complete the verification again." : ""; setBusy(busy); },
        "timeout-callback": () => { turnstileToken = null; turnstileMessage.textContent = isOnline() ? "Please try the verification again, or use the word search." : ""; setBusy(busy); },
        theme: "auto",
      });
    } catch {
      turnstileMessage.textContent = isOnline() ? "Search couldn't get ready. Please try again or use the word search." : "";
    }
  }

  async function fixtureResult(query) {
    fixturePromise ||= fetch("tests/fixtures/package85_package87_ai_filter_cases.json", {cache: "no-store"}).then(response => {
      if (!response.ok) throw new Error("Fixture unavailable");
      return response.json();
    });
    const base = await fixturePromise;
    const extra = await fetch("tests/fixtures/topic_search_cases.json", {cache:"no-store"}).then(response=>response.json());
    const document = {cases:[...base.cases,...extra.cases]};
    const queryKey = value => value.normalize("NFKC").trim().toLocaleLowerCase().replace(/candidate\s*(?:and|\+)\s*reference|candidate|core list/gi, "").replace(/\s+/g," ");
    const target = queryKey(query);
    const item = document.cases.find(candidate => queryKey(candidate.query) === target);
    if (!item) return document.cases.find(candidate => candidate.id === "unsupported").response;
    return item.response;
  }

  async function workerResult(query) {
    const controller = new AbortController();
    pendingRequest = controller;
    const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
    try {
      const requestBody = {
        query: contract.interpreterQuery(query), locale: /[\u3400-\u9fff]/u.test(query) ? "zh-HK" : "en-HK",
        surface: "browse", semanticSearch: true, turnstileToken, anonymousSessionId: anonymousSessionId(),
      };
      let response = await fetch(config.endpoint, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
      if (response.status === 400 && (await response.clone().json().catch(() => null))?.error?.code === "INVALID_REQUEST") {
        const {semanticSearch, ...legacyBody} = requestBody;
        void semanticSearch;
        response = await fetch(config.endpoint, {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(legacyBody),signal:controller.signal});
      }
      if (!response.ok) throw new Error(response.status === 429 ? "AI search is busy. Try again later." : "AI search is unavailable.");
      return response.json();
    } finally {
      clearTimeout(timer);
      turnstileToken = null;
      if (widgetId && window.turnstile && isOnline()) window.turnstile.reset(widgetId);
      if (pendingRequest === controller) pendingRequest = null;
    }
  }

  async function previewRequest() {
    const query = input.value.trim();
    if (!query || query.length > 300 || busy) return;
    const localResult = window.HKELE_AI_REQUEST_GUARD.retired(query) ? window.HKELE_AI_REQUEST_GUARD.retiredResult(query) : null;
    const scopeAtRequest = selectedScope();
    const viewAtRequest = selectedView();
    const isCurrent = () => input.value.trim() === query && selectedScope() === scopeAtRequest && selectedView() === viewAtRequest;
    if (!isOnline()) { updateNetworkState(); return; }
    if (!localResult && !config.fixtureMode && (!config.configured || !turnstileToken)) {
      setMessage("Please complete the verification and try again.", "error");
      return;
    }
    setBusy(true);
    setMessage("");
    clearPreview();
    try {
      const raw = localResult || (config.fixtureMode ? await fixtureResult(query) : await workerResult(query));
      if (!isOnline() || !isCurrent()) return;
      const checked = contract.validateResult(raw);
      renderInterpretation(window.HKELE_AI_REQUEST_GUARD.guard(query, checked));
    } catch (error) {
      if (!isOnline() || !isCurrent()) return;
      setMessage(error instanceof Error && error.message === "AI search is busy. Try again later."
        ? "Search is busy. Try again shortly or use the word search."
        : "We couldn't complete the search. Try again or use the word search.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmRequest() {
    if (!interpretation?.filters || busy || !window.HKELE_BROWSE_ADAPTER) return;
    setBusy(true);
    try {
      const reviewed = interpretation;
      const result = await window.HKELE_BROWSE_ADAPTER.apply(reviewed.filters, reviewed.teacherScope);
      if (reviewed !== interpretation) return;
      activeTitle.textContent = `${result.matchedBeforeLimit.toLocaleString("en")} ${reviewed.filters.semanticQuery ? "HK-ELE suggestions" : "matches"} · showing first ${result.availableItems.toLocaleString("en")}`;
      activeConditions.textContent = displayConditions(reviewed.filters, reviewed.teacherScope).join(" · ");
      const topicNote = document.querySelector("#ai-semantic-note");
      topicNote.hidden = !reviewed.filters.semanticQuery;
      active.hidden = false;
      setExpanded(false);
      setMessage(reviewed.filters.semanticQuery ? "AI suggests which words fit your request. HK-ELE provides the word information. Check meanings for your lesson." : "");
      document.querySelector("#family-table")?.scrollIntoView({block: "start", behavior: "smooth"});
    } catch {
      setMessage("We couldn't show these results. Try again or adjust the word search.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function clearApplied({edit = false} = {}) {
    if (window.HKELE_BROWSE_ADAPTER) await window.HKELE_BROWSE_ADAPTER.clear();
    active.hidden = true;
    clearPreview();
    setMessage("");
    if (edit) setExpanded(true);
  }

  function updateNetworkState() {
    const connected = isOnline();
    networkNote.hidden = connected;
    turnstileHost.hidden = !connected;
    turnstileMessage.textContent = "";
    setMessage("");
    if (!connected) {
      turnstileToken = null;
      pendingRequest?.abort();
      if (widgetId && window.turnstile) window.turnstile.remove?.(widgetId);
      widgetId = null;
    } else if (toggle.getAttribute("aria-expanded") === "true") {
      void prepareProtection();
    }
    setBusy(busy);
  }

  toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
  input.addEventListener("input", () => { clearPreview(); setMessage(""); setBusy(false); });
  previewButton.addEventListener("click", () => void previewRequest());
  editButton.addEventListener("click", () => { clearPreview(); setMessage(""); input.focus(); });
  confirmButton.addEventListener("click", () => void confirmRequest());
  activeEdit.addEventListener("click", () => void clearApplied({edit: true}));
  activeClear.addEventListener("click", () => void clearApplied());
  panel.querySelectorAll("[data-ai-example]").forEach(button => button.addEventListener("click", () => {
    if (busy) return;
    input.value = button.dataset.aiExample;
    clearPreview();
    setMessage("");
    setBusy(false);
  }));
  window.addEventListener("hkele:manual-browse-change", () => {
    active.hidden = true;
    pendingRequest?.abort();
    clearPreview();
    setMessage("");
  });
  window.addEventListener("offline", updateNetworkState);
  window.addEventListener("online", updateNetworkState);
  setExpanded(false);
  updateNetworkState();
})();
