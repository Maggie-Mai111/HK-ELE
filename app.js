(() => {
  "use strict";

  let lessonStorage;
  try { lessonStorage = globalThis.localStorage; } catch { lessonStorage = null; }
  const lessonStore = globalThis.HKELE_LESSON_LIBRARY.create(lessonStorage);
  const initialLibrary = lessonStore.library;
  const initialLesson = initialLibrary.lessons.find(item => item.id === initialLibrary.activeId);
  const lesson = globalThis.HKELE_LESSON;
  const COLUMN_KEY = "hkele-phase1v-columns-v1";
  const columnDefs = [
    ["family", "Word family", true],
    ["status", "HK-ELE lists", true], ["overall", "Overall family rank", true],
    ["hk", "HK family rank / band", true],
    ["external", "US grade reference", true], ["academic", "Academic Word List (AWL)", true],
    ["subjects", "Middle School Vocabulary List (MSVL)", true],
    ["root", "Greek/Latin root", true], ["root_meaning", "Root meaning", true],
    ["prefix", "Prefix", true], ["suffix", "Suffix", true],
    ["view", "View", true], ["add", "Add", true],
  ];
  const columnWeights = {family:9, status:9.5, overall:6.5, hk:8, first_seen:8, external:9,
    academic:7, subjects:9, root:6.5, root_meaning:8.5, prefix:4.5, suffix:4.5, view:5, add:5};
  const views = ["home", "browse", "check", "list"];
  const defaultView = "home";
  const MSVL_ORDER = globalThis.HKELE_EVIDENCE_TOKENS.subjectLabels;
  const browseFilters = globalThis.HKELE_BROWSE_COLUMN_FILTERS;
  const matchedBrowseForm = row => row?.column_match_form || row?.ai_match_form;
  const state = {
    coverageTarget:"95", scope: "full", sort: "overall", page: 1, pageSize: 25, total: 0, rows: [],
    aiFilters: null, aiRestore: null, familySearch:null, columnFilters:{}, browseResultUnit:"family",
    library:initialLibrary, lessonEditVersion:0, selected:initialLesson.items, lessonTitle:initialLesson.title, lessonSelection:new Set(), lessonLimit:6, lessonOpen:new Set(), undoList:null, columns: loadColumns(), detail: null, selectedForm: "", formFilter: "",
    formFilters: {hk:new Set(), first:new Set(), external:new Set(), academic:new Set()},
    cpbTokens: new Set(globalThis.HKELE_CPB100.tokens), textAudit: [],
    view:defaultView, scrollPositions:{}, wordReturn:null, checkedText:null, textRequest:0,
  };
  const familyResults = globalThis.HKELE_WORD_FAMILY_RESULTS;
  const familyFrequency = familyResults.createReader();
  const searchGate = familyResults.createRequestGate();
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
  const blank = value => value === null || value === undefined || String(value).trim() === "";
  const shown = value => blank(value) ? "—" : esc(value);
  const integer = value => blank(value) ? "—" : Number(value).toLocaleString();
  const decimal = value => blank(value) ? "—" : Number(value).toLocaleString(undefined, {maximumFractionDigits: 6});
  const generalAvailability = family => family.general_evidence_status === "UNAVAILABLE_NOT_ZERO" || blank(family.bawf_family_zipf) ? "—" : "Available";
  const browseShown = value => blank(value) ? "—" : esc(value);
  const browseInteger = value => blank(value) ? "—" : Number(value).toLocaleString();
  const browseYes = value => value === true || value === 1 ? "Yes" : "—";
  const normalized = value => String(value || "").normalize("NFKC").trim().toLocaleLowerCase();
  const yes = value => value === true || value === 1 ? "Yes" : "—";
  const statusLabel = value => value === "Candidate" || value === "Core list" || value === "HK-ELE Word List" ? "HK-ELE Word List" : "Full database";
  function familyListBadges(family, caption = false) {
    const lists = globalThis.HKELE_COVERAGE_LISTS.familyMemberships(family);
    if (!lists.length) return '<span class="set-pill other">Outside HK-ELE lists</span>';
    return `<span class="core-list-badges">${caption ? "<small>HK-ELE lists</small>" : ""}${lists.map(target =>
      `<span class="set-pill core" title="${esc(globalThis.HKELE_COVERAGE_LISTS.labels[target])}">${target}%<span class="core-list-badge-caption"> list</span></span>`
    ).join("")}</span>`;
  }

  function identityNote(result) {
    const kind = result.identity_exception?.current_classification;
    if (kind === "COUNTRY_ABBREVIATION_OR_OTHER_CONTEXT_REQUIRED") return "US can mean the United States. Check how it is used in your sentence.";
    if (kind === "CONTEXT_REQUIRED_DO_VERB_OR_DOE_PLURAL") return "Does can be a form of do or the plural of doe. Check the sentence.";
    if (kind === "REGISTERED_CONTRACTION_ROUTE") return "Try the full form of this contraction.";
    return result.identity_exception?.teacher_display || "";
  }

  const {badge, chips, recordBadges, msvlSubjects} = globalThis.HKELE_EVIDENCE_TOKENS;
  function hasAwl(form, family) {
    const value = form ? form.awl : family?.awl;
    return value === true || value === 1 || value === "1";
  }
  function wordFormBadges(form, awlLabel) {
    return recordBadges({
      ...globalThis.HKELE_STATIC_API.wordParts(form),
      firstSeen: form?.first_seen_hk_textbooks,
      external: form?.external_level_reference,
      awl: hasAwl(form, null),
      msvl: form?.msvl,
      subjects: form?.academic_subject_evidence,
    }, awlLabel);
  }
  const teacherBandLabel = value => String(value ?? "").replace(/\b(\d+)k\b/gi, (_, number) => (Number(number) * 1000).toLocaleString("en"));
  function rankBand(rank, band) {
    const parts = [blank(rank) ? "" : integer(rank), blank(band) ? "" : teacherBandLabel(band)].filter(Boolean);
    return parts.length ? parts.join(" · ") : "—";
  }

  async function enrichBrowseRows(rows) {
    const details = await Promise.all(rows.map(row => {
      const form = matchedBrowseForm(row);
      const retain = form ? `?retain_form=${encodeURIComponent(form)}` : "";
      return json(`/families/${encodeURIComponent(row.baseword_key)}${retain}`);
    }));
    return rows.map((row, index) =>
      window.HKELE_STATIC_API.displayedWordEvidence(row, details[index].forms, matchedBrowseForm(row) || row.display_family));
  }

  function loadColumns() {
    const defaults = Object.fromEntries(columnDefs.map(([key, , initial]) => [key, initial]));
    try { return {...defaults, ...(JSON.parse(localStorage.getItem(COLUMN_KEY) || "null") || {})}; }
    catch { return defaults; }
  }
  function saveList() {
    const saved = libraryUi.persist();
    refreshLessonContext();
    return saved;
  }
  function refreshLessonContext() {
    updateListCount();
    textWorkspace.refreshActions();
    $$('[data-add-family]').forEach(button => {
      const added = state.selected.some(item => item.baseword_key === button.dataset.addFamily);
      button.disabled = added; button.textContent = added ? "Added ✓" : "Add";
    });
    refreshSearchAddButtons();
  }
  function saveColumns() { localStorage.setItem(COLUMN_KEY, JSON.stringify(state.columns)); }
  function toast(message) { const node = $("#toast"); node.textContent = message; node.classList.add("show"); setTimeout(() => node.classList.remove("show"), 1800); }
  async function json(path, options = {}) { if(state.view==="check"||(state.view==="word"&&state.wordReturn?.view==="check"))path+=(path.includes("?")?"&":"?")+"view=all"; return window.HKELE_STATIC_API.request(path, options); }

  let restoringNavigation = false, navigationId = 0;
  const navigationSession = String(Date.now()) + Math.random(), wordSnapshots = new Map();
  function wordSnapshot() {
    return {detail:state.detail,selectedForm:state.selectedForm,formFilter:state.formFilter,
      formFilters:state.formFilters,wordReturn:state.wordReturn,reviewOccurrence:state.reviewOccurrence};
  }
  function rememberWordPosition() {
    const entry = history.state?.hkele;
    if(state.view === "word" && entry?.session === navigationSession && entry.view === "word")
      wordSnapshots.set(entry.id,{...wordSnapshot(),y:window.scrollY});
  }
  function recordNavigation(name) {
    if(restoringNavigation) return;
    const old = history.state?.hkele;
    if(state.view === "word" && name !== "word") rememberWordPosition();
    if(name === "word") {
      const id = old?.session === navigationSession && old.view === "word" ? old.id : ++navigationId;
      wordSnapshots.set(id,{...wordSnapshot(),y:0});
      const entry={hkele:{session:navigationSession,view:name,id,returnView:state.wordReturn?.view || "browse"}};
      if(old?.session === navigationSession && old.view === "word") history.replaceState(entry,"","#word");
      else history.pushState(entry,"","#word");
    } else if(old?.view !== name || location.hash !== "#"+name || old?.session !== navigationSession) {
      const entry={hkele:{session:navigationSession,view:name}};
      if(location.hash === "#"+name) history.replaceState(entry,"","#"+name);
      else history.pushState(entry,"","#"+name);
    }
  }
  function restoreNavigation() {
    const entry=history.state?.hkele, hash=location.hash.slice(1);
    if(entry?.session === navigationSession && entry.view === "word" && hash === "word") {
      const snapshot=wordSnapshots.get(entry.id);
      if(snapshot && state.view !== "word") {
        detailRequest += 1; restoringNavigation=true;
        try {Object.assign(state,snapshot);renderWord();showView("word");
          requestAnimationFrame(()=>{if(state.view==="word")scrollTo({top:snapshot.y||0,behavior:"instant"});});
        } finally {restoringNavigation=false;}
      }
      return;
    }
    const target=views.includes(hash) ? hash : views.includes(entry?.returnView) ? entry.returnView : defaultView;
    if(state.view===target && hash===target)return;
    // Save the card before changing views; the new history entry already belongs to the destination.
    if(state.view==="word") for(const [id,value] of wordSnapshots)
      if(value.detail===state.detail)wordSnapshots.set(id,{...wordSnapshot(),y:window.scrollY});
    detailRequest += 1; restoringNavigation=true;
    try {showView(target,true);} finally {restoringNavigation=false;}
    if(hash!==target)history.replaceState({hkele:{session:navigationSession,view:target}},"","#"+target);
  }
  function returnFromWord() {
    if(history.state?.hkele?.session===navigationSession && history.state.hkele.view==="word") history.back();
    else showView(state.wordReturn?.view || "browse",true);
  }
  function showView(name, restore = false) {
    recordNavigation(name);
    if (name !== "browse") {
      searchGate.cancel();
      if (state.familySearch?.loading) clearFamilySearch(false);
    }
    if (state.view !== "word") state.scrollPositions[state.view] = window.scrollY;
    $$(".view").forEach(view => view.classList.toggle("active", view.id === `view-${name}`));
    state.view = name;
    if(name === "word") $("#back-to-browse").textContent = state.wordReturn?.view === "check" ? "← Back to text" : state.wordReturn?.view === "list" ? "← Back to selected words" : "← Back to results";
    updateListCount();
    $(".lesson-context-controls").hidden = name !== "list" || !state.library.lessons.some(item => item.id !== state.library.activeId && item.items.length > 0);
    $(".lesson-context").classList.toggle("home-context", name === "home");
    $$(".nav-button").forEach(button => {
      const current = button.dataset.view === (name === "word" ? state.wordReturn?.view : name);
      button.classList.toggle("active", current);
      if (current) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });

    if (name === "list") renderList();
    if (name === "check") textWorkspace.resizeEditor();
    const returnPoint = restore && state.wordReturn?.view === name ? state.wordReturn : null;
    window.requestAnimationFrame(() => {
      if (state.view !== name) return;
      window.scrollTo({top: returnPoint?.y ?? (restore ? state.scrollPositions[name] || 0 : 0), behavior: "instant"});
      const target = returnPoint?.target?.isConnected ? returnPoint.target : (returnPoint?.selector ? $(returnPoint.selector) : null) || $(name === "word" ? "#back-to-browse" : `#view-${name} h1`);
      if (target) { if (!target.matches("button,input,a,[tabindex]")) target.tabIndex=-1; target.focus({preventScroll:true}); }
    });
  }

  function buildColumnMenu() {
    const fixed = new Set(["family", "status", "view", "add"]);
    state.columns.status = true;
    $("#column-choices").innerHTML = columnDefs.map(([key, label]) => `<label class="column-choice"><input type="checkbox" data-column="${key}" ${state.columns[key] ? "checked" : ""} ${fixed.has(key) ? "disabled" : ""}> ${esc(label)}</label>`).join("");
    $$('[data-column]').forEach(box => box.addEventListener("change", () => {
      state.columns[box.dataset.column] = box.checked; saveColumns(); renderBrowseTable();
    }));
  }

  function browseRowAdded(row) {
    const word = matchedBrowseForm(row);
    return state.selected.some(item=>item.baseword_key===row.baseword_key && (!word || item.selected_forms.some(form=>normalized(form)===normalized(word))));
  }

  function renderBrowseFilterSummary() {
    const active = [...(state.scope !== "full" ? [["status",state.scope]] : []), ...Object.entries(state.columnFilters)];
    $("#browse-filter-summary").hidden = active.length === 0;
    $("#browse-filter-list").innerHTML = active.map(([key,value]) => {
      const label = `${browseFilters.fields[key].short}: ${browseFilters.describe(key,value)}`;
      return `<span class="browse-filter-chip"><button type="button" data-browse-column="${key}" aria-label="Edit filter: ${esc(label)}">${esc(label)}</button><button type="button" data-remove-filter="${key}" aria-label="Remove filter: ${esc(label)}">×</button></span>`;
    }).join("");
  }

  function openBrowseFilter(key) {
    const field = browseFilters.fields[key];
    const [,label] = columnDefs.find(([column]) => column === key);
    const dialog = $("#browse-filter-dialog"), form = $("#browse-filter-form"), active = state.columnFilters[key];
    const optionMenu = (name,choices,value,anyLabel="Any") => `<select name="${name}">${anyLabel ? `<option value="">${anyLabel}</option>` : ""}${choices.map(([id,text]) =>
      `<option value="${esc(id)}"${value===id ? " selected" : ""}>${esc(text)}</option>`).join("")}</select>`;
    form.dataset.column = key;
    $("#browse-filter-title").textContent = `Filter by ${label}`;
    if (field.kind === "choice") {
      const value = key === "status" ? state.scope : active;
      $("#browse-filter-inputs").innerHTML = `<label>${esc(label)}${optionMenu("choice",field.choices(),value,key==="status"?"":"Any")}</label>`;
    } else if (field.kind === "text") {
      $("#browse-filter-inputs").innerHTML = `<label>${esc(field.input)}<input type="text" name="choice" maxlength="120" placeholder="${esc(field.placeholder || "")}" value="${esc(active || "")}"></label>`;
    } else {
      $("#browse-filter-inputs").innerHTML = `${field.kind === "rankBand" ? `<label>HK frequency band${optionMenu("band",field.choices(),active?.band)}</label>` : ""}
        <div class="browse-filter-ranks"><label>Minimum rank<input name="min" type="number" min="1" step="1" value="${active?.min ?? ""}"></label>
        <label>Maximum rank<input name="max" type="number" min="1" step="1" value="${active?.max ?? ""}"></label></div>`;
    }
    $("#browse-filter-error").textContent = "";
    $("#browse-filter-remove").hidden = key === "status" ? state.scope === "full" : active === undefined;
    dialog.showModal();
    $("#browse-filter-inputs :is(input,select)").focus();
  }

  function updateBrowseFilter(key, value, fromDialog = false) {
    if (key === "status") state.scope = value || "full";
    else if (value === undefined) delete state.columnFilters[key];
    else state.columnFilters[key] = value;
    clearAiForManualBrowseChange();
    state.page = 1;
    if (fromDialog) $("#browse-filter-dialog").close();
    renderBrowseFilterSummary();
    syncBrowseControls();
    $(`#family-head [data-browse-column="${key}"]`)?.focus({preventScroll:true});
    void loadFamilies();
  }

  function bindBrowseFilters() {
    const dialog = $("#browse-filter-dialog"), form = $("#browse-filter-form");
    for (const selector of ["#family-head","#browse-filter-list"]) {
      $(selector).addEventListener("click",event => {
        const remove = event.target.closest("button[data-remove-filter]");
        if (remove) { updateBrowseFilter(remove.dataset.removeFilter,undefined); return; }
        const button = event.target.closest("button[data-browse-column]");
        if (button) openBrowseFilter(button.dataset.browseColumn);
      });
    }
    form.addEventListener("submit",event => {
      event.preventDefault();
      const key = form.dataset.column, data = new FormData(form);
      try {
        const value = key === "status" ? data.get("choice") : browseFilters.clean(key,
          data.has("choice") ? data.get("choice") : {min:data.get("min"),max:data.get("max"),band:data.get("band")});
        updateBrowseFilter(key,value,true);
      } catch (error) { $("#browse-filter-error").textContent = error.message; }
    });
    $("#browse-filter-cancel").addEventListener("click",() => dialog.close());
    $("#browse-filter-remove").addEventListener("click",() => updateBrowseFilter(form.dataset.column,undefined,true));
    $("#browse-filter-clear").addEventListener("click",() => {
      state.columnFilters = {};
      updateBrowseFilter("status",undefined);
    });
  }
  function renderBrowseTable() {
    const unit = state.browseResultUnit === "word" ? "matching word forms" : "word families";
    $("#browse-result-count").innerHTML = `<strong>${state.total.toLocaleString()}</strong> ${unit}`;
    const focusedColumn = document.activeElement?.closest("#family-head") ? document.activeElement.dataset.browseColumn : undefined;
    const visible = columnDefs.filter(([key]) => state.columns[key]);
    const totalWeight = visible.reduce((total, [key]) => total + columnWeights[key], 0);
    const columnWidths = $("#family-column-widths");
    if (columnWidths) columnWidths.innerHTML = visible.map(([key]) => `<col data-col="${key}" style="width:${(columnWeights[key] / totalWeight * 100).toFixed(4)}%">`).join("");
    const groups = [["Word family", ["family", "status"]], ["Frequency", ["overall", "hk"]], ["Grade & word lists", ["external", "academic", "subjects"]], ["Word parts", ["root", "root_meaning", "prefix", "suffix"]], ["Actions", ["view", "add"]]];
    $("#family-column-groups").innerHTML = groups.map(([label, keys]) => { const count = keys.filter(key => state.columns[key]).length; return count ? `<th colspan="${count}" scope="colgroup">${label}</th>` : ""; }).join("");
    $("#family-head").innerHTML = visible.map(([key,label]) => {
      const title = key === "root" ? "Greek/<wbr>Latin root" : esc(label);
      const active = key === "status" ? state.scope !== "full" : state.columnFilters[key] !== undefined;
      const content = browseFilters.fields[key]
        ? `<button type="button" class="browse-column-filter${active?" is-filtered":""}" data-browse-column="${key}" aria-haspopup="dialog" aria-label="Filter by ${esc(label)}${active?", filter applied":""}">${title}<span aria-hidden="true"> ▾</span></button>`
        : title;
      return `<th scope="col" data-col="${key}" title="${esc(label)}" aria-label="${esc(label)}" ${key==="family"?'class="family-cell"':""}>${content}</th>`;
    }).join("");
    if (focusedColumn) $(`#family-head [data-browse-column="${focusedColumn}"]`)?.focus({preventScroll:true});
    renderBrowseFilterSummary();
    const manual = Object.keys(state.columnFilters).length > 0;
    $("#family-body").innerHTML = state.rows.length ? state.rows.map((row, rowIndex) => {
      const matchingForm = matchedBrowseForm(row);
      const evidence = recordBadges({
        firstSeen: row.browse_first_seen_hk_textbooks, external: row.browse_external_level_reference,
        awl: hasAwl({awl:row.browse_awl}, null), msvl: row.browse_msvl,
        subjects: row.browse_academic_subject_evidence, root: row.browse_root,
        meaning: row.browse_root_meaning, prefix: row.browse_prefix, suffix: row.browse_suffix,
      });
      const cells = {
        family: `<td class="family-cell"><button class="family-link" data-view-family="${esc(row.baseword_key)}" data-browse-row="${rowIndex}">${esc(matchingForm || row.display_family)}</button>${matchingForm ? `<small class="family-reference">Family: ${esc(row.display_family)}</small>` : ""}</td>`,
        status: `<td class="status-cell">${familyListBadges(row)}</td>`,
        overall: `<td class="overall-cell">${browseInteger(row.overall_frequency_order)}</td>`,
        hk: `<td class="hk-cell"><strong>${browseInteger(row.current_hk_frequency_rank)}</strong><span class="hint">${browseShown(teacherBandLabel(row.current_hk_frequency_band))}</span></td>`,
        first_seen: `<td class="evidence-cell first-seen-cell">${evidence.firstSeen}</td>`,
        external: `<td class="evidence-cell external-cell">${evidence.external}</td>`,
        academic: `<td class="evidence-cell academic-cell">${evidence.awl}</td>`,
        subjects: `<td class="evidence-cell subjects-cell">${evidence.msvl}</td>`,
        root: `<td class="morph-cell root-cell">${evidence.root}</td>`,
        root_meaning: `<td class="morph-cell root-meaning-cell">${evidence.meaning}</td>`,
        prefix: `<td class="morph-cell affix-cell">${evidence.prefix}</td>`,
        suffix: `<td class="morph-cell affix-cell">${evidence.suffix}</td>`,
        view: `<td class="action-cell"><button data-view-family="${esc(row.baseword_key)}" data-browse-row="${rowIndex}">View</button></td>`,
        add: `<td class="action-cell"><button class="primary" data-add-family="${esc(row.baseword_key)}" data-browse-row="${rowIndex}" ${browseRowAdded(row) ? "disabled" : ""}>${browseRowAdded(row) ? "Added ✓" : "Add"}</button></td>`,
      };
      return `<tr>${visible.map(([key]) => cells[key]).join("")}</tr>`;
    }).join("") : `<tr><td class="browse-empty" colspan="${visible.length}">${manual ? "No words match these filters in this word list." : esc(globalThis.HKELE_LESSON_LIBRARY.emptyMessage(Boolean(state.aiFilters), state.scope === "core"))} <button data-empty-reset type="button">${manual || state.aiFilters ? "Clear filters" : state.scope === "core" ? "Search All entries" : "Reload words"}</button></td></tr>`;
    $('[data-empty-reset]')?.addEventListener("click", () => {
      if (manual) {
        state.columnFilters = {};
        updateBrowseFilter("family",undefined);
        return;
      }
      clearAiForManualBrowseChange(); state.scope="full"; state.page=1; syncBrowseControls(); loadFamilies();
    });
    $$('[data-view-family]').forEach(button => button.addEventListener("click", () => openFamily(button.dataset.viewFamily, matchedBrowseForm(state.rows[Number(button.dataset.browseRow)]))));
    $$('[data-add-family]').forEach(button => button.addEventListener("click", () => {
      const row=state.rows[Number(button.dataset.browseRow)];
      const form = matchedBrowseForm(row);
      if(form)addToList(row.ai_source_family || row,form,"Find words");else addFamilyByKey(button.dataset.addFamily);
    }));
  }

  let browseRequest = 0;
  async function loadFamilies({resetResults = false} = {}) {
    const ticket = ++browseRequest, table = $("#browse-table-shell");
    const manual = Object.keys(state.columnFilters).length > 0;
    if (resetResults || manual || state.browseResultUnit === "word") {
      $("#browse-result-count").textContent = "Finding matches…";
      $("#family-body").innerHTML = '<tr><td colspan="14">Finding matches…</td></tr>';
      $("#prev-page").disabled = true;
      $("#next-page").disabled = true;
    }
    table.setAttribute("aria-busy","true");
    try {
      const params = new URLSearchParams({scope:state.scope, sort:state.sort, page:String(state.page), page_size:String(state.pageSize)});
      if (state.aiFilters) params.set("ai_filters", JSON.stringify(state.aiFilters));
      else if (manual) params.set("column_filters", JSON.stringify(state.columnFilters));
      const data = await json(`/families?${params}`);
      if (ticket !== browseRequest) return null;
      const rows = await enrichBrowseRows(data.families);
      if (ticket !== browseRequest) return null;
      state.rows = rows;
      state.total = data.available_items;
      state.browseResultUnit = data.result_unit || "family";
      renderBrowseTable();
      const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
      $("#page-label").textContent = `Page ${state.page} of ${pages}`;
      $("#prev-page").disabled = state.page <= 1; $("#next-page").disabled = state.page >= pages;
      return data;
    } catch {
      if (ticket === browseRequest) {
        $("#browse-result-count").textContent = "";
        $("#family-body").innerHTML = '<tr><td colspan="14">We couldn’t load the words. <button type="button" data-retry-browse>Try again</button></td></tr>';
        $("[data-retry-browse]").addEventListener("click",loadFamilies);
      }
      return null;
    } finally {
      if (ticket === browseRequest) table.removeAttribute("aria-busy");
    }
  }

  function syncBrowseControls() {
    const familiar = globalThis.HKELE_WORD_VIEW.get() === "familiar";
    const edition = familiar ? "Familiar forms" : "All forms";
    $("#browse-list-current").textContent = edition;
    $("#change-word-view").textContent = familiar ? "Use all forms" : "Use familiar forms";
    $("#browse-view-status").textContent = edition;
    $("#browse-view-status").hidden = !familiar;
    $("#use-all-forms").hidden = !familiar;
    renderBrowseFilterSummary();
    const search = state.familySearch;
    $("#sort-select").innerHTML = search
      ? '<option value="frequency-desc">Most frequent forms</option><option value="frequency-asc">Least frequent forms</option><option value="az">A–Z</option><option value="za">Z–A</option>'
      : '<option value="overall">Overall family rank</option><option value="hk">HK family rank</option><option value="az">A–Z</option>';
    $("#sort-select").value = search ? search.sort : state.sort;
    $("#page-size").value = String(state.pageSize);
  }

  function syncDownloadChoices() {
    const scope = $("#download-list-choice").value;
    globalThis.HKELE_LIST_DOWNLOAD?.refresh(scope);
    for (const id of ["#download-full-database","#download-familiar-database"]) $(id).hidden = scope !== "full";
  }

  function changeBrowseWordForms(edition) {
    globalThis.HKELE_WORD_VIEW.set(edition);
    clearAiForManualBrowseChange();
    state.page = 1;
    clearFamilySearch();
    $("#browse-list-selector").open = false;
    $("#browse-list-selector > summary").focus();
    loadFamilies({resetResults:true});
  }

  function clearAiForManualBrowseChange() {
    state.aiFilters = null;
    state.aiRestore = null;
    window.dispatchEvent(new CustomEvent("hkele:manual-browse-change"));
  }

  function clearFamilySearch(clearInput = true) {
    searchGate.cancel(); detailRequest += 1;
    state.familySearch = null;
    if (clearInput) $("#browse-search").value = "";
    $("#search-feedback").classList.add("hidden");
    renderFamilySearch(); syncBrowseControls();
  }
  function refreshSearchAddButtons() {
    $$('[data-search-add]').forEach(button => {
      const group = state.familySearch?.groups[Number(button.dataset.group)];
      const item = state.selected.find(item => item.baseword_key === group?.family.baseword_key);
      const added = item?.selected_forms?.some(form => familyResults.normalize(form) === familyResults.normalize(button.dataset.form));
      button.disabled = Boolean(added); button.textContent = added ? "Added ✓" : "Add";
    });
  }
  function renderFamilySearch() {
    const search = state.familySearch, host = $("#family-search-results");
    const active = Boolean(search);
    $("#view-browse").classList.toggle("word-search-mode", active);
    ["#browse-table-shell", ".browse-results-bar", "#view-browse .table-scroll-hint", "#view-browse .pagination"].forEach(selector => $(selector).hidden = active);
    host.hidden = !active;
    if (!search) { host.innerHTML = ""; return; }
    const mainGroups = search.groups.filter(group => !group.otherUse).length;
    const otherGroups = search.groups.length - mainGroups;
    const groupCount = otherGroups
      ? `${mainGroups} main word ${mainGroups === 1 ? "family" : "families"} · ${otherGroups} other recorded ${otherGroups === 1 ? "use" : "uses"}`
      : `${search.groups.length} matching word families`;
    host.innerHTML = `<div class="family-search-toolbar"><div><h2 tabindex="-1" id="family-search-title">Results for “${esc(search.query)}”</h2>${search.loading ? "<p>Finding related words…</p>" : (search.groups.length > 1 || otherGroups) ? `<p>${groupCount}</p>` : ""}</div><div class="family-search-actions"><button type="button" id="change-search-options">Browse options</button><button type="button" id="clear-word-search">Back to word list</button></div></div>
      ${!search.loading && otherGroups && !mainGroups ? '<p class="search-feedback">No main word family is recorded for this word form. Open <strong>Other recorded use</strong> to check the available matches.</p>' : ""}
      ${search.message ? `<p class="search-feedback">${esc(search.message)}</p>` : ""}
      ${search.suggestions?.length ? `<div class="search-suggestions" aria-label="Suggested words"><strong>Did you mean:</strong> ${search.suggestions.map(word=>`<button type="button" data-suggest-word="${esc(word)}">${esc(word)}</button>`).join(" ")}</div>` : ""}
      ${search.expression ? compoundUi.html(search.expression,"Find words") : ""}${search.expressionLayerStatus === "UNAVAILABLE" ? '<p class="hint">Connect or update the wordlist to check compound words.</p>' : ""}
      ${search.frequencyError ? '<p class="family-search-note" role="status">Frequency sorting is temporarily unavailable. You can still view and choose words.<button type="button" class="family-search-retry" id="retry-word-frequencies">Retry sorting</button></p>' : ""}
      ${search.groups.map((group, groupIndex) => {
        const family = group.family;
        const allForms = familyResults.sortedForms(group.forms, search.query, group.frequencies, search.sort);
        const expanded = search.expandedGroups?.has(family.baseword_key) || false;
        const preview = familyResults.previewForms(allForms, family.baseword_key);
        const forms = expanded ? allForms : preview;
        const rows = forms.map(({form, isSearch}) => {
          const evidence = wordFormBadges(form);
          return `<tr${isSearch ? ' class="search-hit"' : ""}><th scope="row"><button type="button" class="form-search-link" data-search-view data-group="${groupIndex}" data-form="${esc(form.form)}">${esc(form.form)}</button>${isSearch ? '<span class="your-search">Your search</span>' : ""}</th>
            <td>${evidence.external}</td>
            <td>${evidence.awl}</td><td>${evidence.msvl}</td>
            <td>${evidence.root}</td><td>${evidence.meaning}</td><td>${evidence.prefix}</td><td>${evidence.suffix}</td>
            <td><button type="button" data-search-view data-group="${groupIndex}" data-form="${esc(form.form)}">View</button></td><td><button type="button" class="primary" data-search-add data-group="${groupIndex}" data-form="${esc(form.form)}">Add</button></td></tr>`;
        }).join("");
        const remaining = allForms.length - preview.length;
        const toggle = expanded ? "Show fewer forms" : `Show ${remaining} more ${remaining === 1 ? "form" : "forms"}`;
        const count = forms.length === allForms.length ? `${forms.length} ${forms.length === 1 ? "form" : "forms"}` : `${forms.length} of ${allForms.length} forms shown`;
        const groupHtml = `<section class="family-search-group" aria-label="${esc(family.display_family)} word family">
          <header class="family-search-heading">
            <div class="family-search-identity"><h3>Word family: ${esc(family.display_family)}</h3>${familyListBadges(family, true)}</div>
            <dl class="family-search-ranks">
              <div><dt>Overall rank</dt><dd>${integer(family.overall_frequency_order)}</dd></div>
              <div><dt>HK rank / band</dt><dd>${esc(rankBand(family.current_hk_frequency_rank, family.current_hk_frequency_band))}</dd></div>
            </dl>
          </header>
          ${group.otherUse ? '<p class="family-search-note">This word form is also recorded in another word family. Check the details for that use.</p>' : ""}
          <div class="family-form-preview"><span>${count}</span>${remaining ? `<button type="button" data-show-all-forms="${groupIndex}" aria-expanded="${expanded}">${toggle}</button>` : ""}</div>
          <div class="family-search-scroll" tabindex="0" role="region" aria-label="All word forms in the ${esc(family.display_family)} family"><table class="family-search-table"><colgroup>${[14,11,10,14,8,15,7,7,7,7].map(width => `<col style="width:${width}%">`).join("")}</colgroup><thead><tr><th scope="col">Word</th><th scope="col" title="US grade reference for this word form; not a Hong Kong curriculum level">US grade reference</th><th scope="col">Academic Word List (AWL)</th><th scope="col">Middle School Vocabulary List (MSVL)</th><th scope="col">Greek/Latin root</th><th scope="col">Root meaning</th><th scope="col">Prefix</th><th scope="col">Suffix</th><th scope="col">View</th><th scope="col">Add</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
        return group.otherUse
          ? `<details class="other-family-use" data-other-family="${groupIndex}" ${search.expandedUses?.has(family.baseword_key) ? "open" : ""}><summary>Other recorded use · Family: ${esc(family.display_family)}</summary>${groupHtml}</details>`
          : groupHtml;
      }).join("")}
      <div data-search-uses></div>
      `;
    host.querySelectorAll('[data-suggest-word]').forEach(button=>button.addEventListener('click',()=>{
      $("#browse-search").value=button.dataset.suggestWord;
      searchWordFamily("frequency-desc",{reveal:true});
    }));
    $("#change-search-options").addEventListener("click", () => {
      const options=$("#browse-search-options");
      $("#browse-list-selector").open = true;
      options.style.scrollMarginTop=`${Math.ceil($(".site-header").getBoundingClientRect().height)+16}px`;
      options.focus({preventScroll:true}); options.scrollIntoView({block:"start"});
    });
    $("#clear-word-search").addEventListener("click", () => { clearFamilySearch(); $("#browse-search").focus(); });
    $("#retry-word-frequencies")?.addEventListener("click", () => searchWordFamily(search.sort));
    host.querySelectorAll('[data-search-view]').forEach(button => button.addEventListener("click", () => openFamily(search.groups[Number(button.dataset.group)].family.baseword_key, button.dataset.form)));
    host.querySelectorAll('[data-search-add]').forEach(button => button.addEventListener("click", () => addToList(search.groups[Number(button.dataset.group)].family, button.dataset.form, "Find words")));
    host.querySelectorAll("[data-other-family]").forEach(details => details.addEventListener("toggle", () => {
      const key = search.groups[Number(details.dataset.otherFamily)].family.baseword_key;
      search.expandedUses ||= new Set();
      if (details.open) search.expandedUses.add(key); else search.expandedUses.delete(key);
    }));
    host.querySelectorAll("[data-show-all-forms]").forEach(button => button.addEventListener("click", () => {
      const key = search.groups[Number(button.dataset.showAllForms)].family.baseword_key;
      search.expandedGroups ||= new Set();
      if (search.expandedGroups.has(key)) search.expandedGroups.delete(key); else search.expandedGroups.add(key);
      renderFamilySearch();
      host.querySelector(`[data-show-all-forms="${button.dataset.showAllForms}"]`)?.focus({preventScroll:true});
    }));
    compoundUi.bind(host);
    refreshSearchAddButtons();
    void globalThis.HKELE_LEXICAL_USES?.mount(host.querySelector?.("[data-search-uses]"), search.query);
  }
  async function searchWordFamily(sort = "frequency-desc", {reveal = false} = {}) {
    const query = $("#browse-search").value.trim();
    if (!query) { clearFamilySearch(); return; }
    const ticket = searchGate.next();
    detailRequest += 1;
    const current = () => searchGate.current(ticket) && state.view === "browse" && $("#browse-search").value.trim() === query;
    state.familySearch = {query, sort, loading:true, groups:[], message:"", frequencyError:false};
    renderFamilySearch(); syncBrowseControls();
    try {
      const result = await json(`/search?q=${encodeURIComponent(query)}&view=all`);
      if (!current()) return;
      Object.assign(state.familySearch,{expression:result.expression,expressionLayerStatus:result.expression_layer_status});
      const owners = familyResults.searchCandidates(result);
      if (!owners.length) {
        Object.assign(state.familySearch, {loading:false, message:result.expression ? "" : identityNote(result) || "No automatic match. Try another spelling or word form."});
        if(!result.expression && !result.identity_exception && result.status === "UNMATCHED") {
          const suggestions=await (globalThis.HKELE_STATIC_API.suggestWords?.(query) || Promise.resolve([])).catch(()=>[]);
          if(!current())return;
          state.familySearch.suggestions=suggestions;
        }
      } else {
        const groups = await Promise.all(owners.map(async owner => {
          const [detail, frequency] = await Promise.all([json(`/families/${encodeURIComponent(owner.baseword_key)}?view=all`), familyFrequency.load(owner.baseword_key).then(value => ({value}), () => ({error:true, value:{}}))]);
          return {...detail, ...familyResults.classifySearchGroup(owner, detail, query), frequencies:frequency.value, frequencyError:Boolean(frequency.error)};
        }));
        if (!current()) return;
        groups.sort(familyResults.compareSearchGroups);
        Object.assign(state.familySearch, {loading:false, groups, frequencyError:groups.some(group => group.frequencyError)});
      }
      renderFamilySearch();
      if (reveal) {
        const title=$("#family-search-title");
        title.style.scrollMarginTop=`${Math.ceil($(".site-header").getBoundingClientRect().height)+16}px`;
        title.focus({preventScroll:true}); title.scrollIntoView({block:"start"});
      }
    } catch {
      if (!current()) return;
      Object.assign(state.familySearch, {loading:false, message:"We couldn't load these words. Please try searching again."});
      renderFamilySearch();
    }
  }

  window.HKELE_BROWSE_ADAPTER = Object.freeze({
    async apply(proposedFilters, reviewedScope) {
      clearFamilySearch();
      const filters = window.HKELE_AI_FILTER_CONTRACT.validateConditions(proposedFilters);
      if (filters.earliestObservedFrom || filters.earliestObservedTo) throw new Error("Textbook years are source records, not search filters.");
      const snapshot = {scope:state.scope, sort:state.sort, page:state.page, pageSize:state.pageSize, aiFilters:state.aiFilters, aiRestore:state.aiRestore, columnFilters:state.columnFilters};
      if (!state.aiFilters) state.aiRestore = {scope:state.scope, sort:state.sort, page:state.page, pageSize:state.pageSize, columnFilters:state.columnFilters};
      state.columnFilters = {};
      renderBrowseFilterSummary();
      state.aiFilters = filters;
      state.scope = reviewedScope || (filters.scope === "full" ? "full" : "core");
      state.sort = filters.sort;
      state.page = 1;
      syncBrowseControls();
      const data = await loadFamilies();
      if (state.aiFilters !== filters) return {matchedBeforeLimit:0,availableItems:0};
      if (!data) {
        Object.assign(state, snapshot);
        renderBrowseFilterSummary();
        syncBrowseControls();
        await loadFamilies();
        throw new Error("The controlled filter could not be applied.");
      }
      return {matchedBeforeLimit:data.matched_before_limit, availableItems:data.available_items};
    },
    async clear() {
      clearFamilySearch();
      if (!state.aiFilters) return;
      const restore = state.aiRestore || {scope:"full", sort:"overall", page:1, pageSize:25};
      state.aiFilters = null;
      state.aiRestore = null;
      Object.assign(state, restore);
      renderBrowseFilterSummary();
      syncBrowseControls();
      await loadFamilies();
    },
  });

  function exactForm(detail) {
    return globalThis.HKELE_STATIC_API.exactDisplayedForm(detail.forms, state.selectedForm);
  }
  function evidenceItem(label, content) {
    return `<div class="evidence-item"><span>${esc(label)}</span><strong>${content}</strong></div>`;
  }
  function inlineWordRecords(form, family) {
    const evidence = wordFormBadges(form, "Listed");
    const field = (label, value) => value !== "—"
      ? `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>` : "";
    const group = (title, fields, layout = "grid") => fields
      ? `<section class="inline-record-group"><h3>${esc(title)}</h3><dl class="inline-record-${layout}">${fields}</dl></section>` : "";
    const stages = field("US grade reference", evidence.external)
      + field("HK family rank", badge(integer(family.current_hk_frequency_rank)));
    const lists = field("Academic Word List (AWL)", evidence.awl)
      + field("Middle School Vocabulary List (MSVL)", evidence.msvl);
    const parts = field("Greek/Latin root", evidence.root)
      + field("Root meaning", evidence.meaning)
      + field("Prefix", evidence.prefix)
      + field("Suffix", evidence.suffix);
    return group("Year and frequency", stages) + group("Word lists", lists, "stack") + group("Word parts", parts);
  }
  function distinct(values) {
    return [...new Set(values.filter(value => !blank(value)).map(value => String(value)))].sort((a, b) => a.localeCompare(b, undefined, {numeric:true}));
  }
  function filterSummary(selected) {
    if (!selected.size) return "All";
    if (selected.size === 1) { const v=[...selected][0]; return v === "MSVL" ? "MSVL — Any subject" : MSVL_ORDER.includes(v) ? "MSVL — " + v : v; }
    return `${selected.size} selected`;
  }
  function multiFilterMarkup(id, label, options, selected) {
    const choices = id === "academic" ? [...new Set(options)] : distinct(options);
    const optionLabel=value=>id === "academic" ? value === "MSVL" ? "MSVL — Any subject" : MSVL_ORDER.includes(value) ? "MSVL — " + value : value : value;
    return `<details class="multi-filter" data-filter-details="${esc(id)}"><summary><span>${esc(label)}</span><strong>${esc(filterSummary(selected))}</strong></summary><div class="multi-filter-menu">${choices.map(value => `<label><input type="checkbox" value="${esc(value)}" ${selected.has(value) ? "checked" : ""}> <span>${esc(optionLabel(value))}</span></label>`).join("")}</div></details>`;
  }
  function bindMultiFilter(host, selected, onChange) {
    host.querySelectorAll('input[type="checkbox"]').forEach(box => box.addEventListener("change", () => {
      const hostId = host.id, value = box.value;
      const scrollTop = host.querySelector('.multi-filter-menu')?.scrollTop || 0;
      if (box.checked) selected.add(box.value); else selected.delete(box.value);
      const summary = host.querySelector("summary strong"); if (summary) summary.textContent = filterSummary(selected);
      onChange();
      const updated = document.getElementById(hostId);
      const replacement = [...(updated?.querySelectorAll('input[type="checkbox"]') || [])].find(input => input.value === value);
      replacement?.focus({preventScroll:true});
      const menu = updated?.querySelector('.multi-filter-menu');
      if (menu) menu.scrollTop = scrollTop;
    }));
  }
  function academicTags(form, family) {
    const tags = new Set(msvlSubjects(form?.msvl, form?.academic_subject_evidence));
    if (hasAwl(form, null)) tags.add("AWL");
    if (tags.size && [...tags].some(value => MSVL_ORDER.includes(value))) tags.add("MSVL");
    return tags;
  }
  function selectedMatches(value, selected, matcher = (actual, wanted) => normalized(actual) === normalized(wanted)) {
    if (!selected.size) return true;
    return [...selected].some(wanted => wanted === "No record" ? blank(value) : matcher(value, wanted));
  }
  function selectedAcademicMatches(form, family, selected) {
    if (!selected.size) return true;
    const tags = academicTags(form, family);
    return [...selected].some(value => value === "No record" ? tags.size === 0 : tags.has(value));
  }

  let detailRequest = 0;
  async function openFamily(key, selected = "", occurrence = null) {
    if (key.startsWith("expression:")) { compoundUi.open(state.selected.find(item => item.baseword_key === key)?.expression,"Selected words"); return; }
    const request = ++detailRequest, origin = state.view, lessonId = state.library.activeId;
    const returnPoint = origin === "word" ? state.wordReturn : {view:origin, y:window.scrollY, target:document.activeElement};
    if (origin === "list" && document.activeElement?.dataset.openForm) {
      returnPoint.selector = `[data-list-key="${CSS.escape(key)}"] [data-open-form="${CSS.escape(document.activeElement.dataset.openForm)}"]`;
    }
    const fullView = returnPoint?.view === "check" || returnPoint?.view === "list" || (returnPoint?.view === "browse" && Boolean(state.familySearch));
    const wordView = fullView ? "all" : globalThis.HKELE_WORD_VIEW.get();
    try {
      const detail = await json(`/families/${encodeURIComponent(key)}?retain_form=${encodeURIComponent(selected)}${fullView ? "&view=all" : ""}`);
      if (request !== detailRequest || state.view !== origin || state.library.activeId !== lessonId) return;
      state.detail = {...detail, family:{...detail.family, word_view:wordView}}; state.wordReturn=returnPoint; state.reviewOccurrence=occurrence;
      $("#back-to-browse").textContent = returnPoint.view === "check" ? "← Back to text" : returnPoint.view === "list" ? "← Back to selected words" : "← Back to results";
      state.selectedForm = selected || state.detail.family.display_family;
      state.formFilter = "";
      state.formFilters = {hk:new Set(), first:new Set(), external:new Set(), academic:new Set()};
      renderWord(); showView("word");
    } catch (error) { toast("We couldn't complete that action. Please try again."); }
  }

  function firstSeenMatches(actual, wanted) {
    if (wanted === "Primary") return /^P[1-6]$/i.test(actual || "");
    if (wanted === "Secondary") return /^S[1-6]$/i.test(actual || "");
    return normalized(actual) === normalized(wanted);
  }
  const FORM_TIER_DEFINITIONS = [
    {key:"external", label:"Forms with US grade references", open:true},
    {key:"additional", label:"Other word forms", open:false},
  ];
  function formTier(form) {
    if (!blank(form?.external_level_reference)) return "external";
    return "additional";
  }
  function formTierTable(definition, visibleForms, total, selected, family) {
    const selectedInTier = visibleForms.some(form => form.form_key === selected?.form_key);
    const open = definition.open || selectedInTier;
    const rows = visibleForms.map(form => {
      const picked = form.form_key === selected?.form_key;
      const evidence = wordFormBadges(form);
      return `<tr class="${picked ? "selected-form" : ""}"><td class="sticky-word"><button class="family-link" data-select-form="${esc(form.form_key)}">${esc(form.form)}</button>${picked ? '<span class="selected-marker">Selected word</span>' : ""}</td><td>${evidence.external}</td><td>${evidence.awl}</td><td>${evidence.msvl}</td><td>${evidence.root}</td><td>${evidence.meaning}</td><td>${evidence.prefix}</td><td>${evidence.suffix}</td><td><button class="primary" data-add-form="${esc(form.form_key)}">Add</button></td></tr>`;
    }).join("");
    return `<details class="form-tier form-tier-${definition.key}" ${open ? "open" : ""}><summary><span><strong>${esc(definition.label)}</strong></span><span class="tier-count">${visibleForms.length.toLocaleString()} shown of ${total.toLocaleString()}</span></summary><div class="form-table-shell" tabindex="0" aria-label="Complete word form information"><table class="form-detail-table"><colgroup>${[15,12,9,16,10,17,7,7,7].map(width=>`<col style="width:${width}%">`).join("")}</colgroup><thead><tr><th scope="col" class="sticky-word">Word</th><th scope="col">US grade reference</th><th scope="col">Academic Word List (AWL)</th><th scope="col">Middle School Vocabulary List (MSVL)</th><th scope="col">Greek/Latin root</th><th scope="col">Root meaning</th><th scope="col">Prefix</th><th scope="col">Suffix</th><th scope="col">Add</th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="tier-empty">No word forms match these filters.</td></tr>'}</tbody></table></div></details>`;
  }
  function formPassesFilters(form, family) {
    
    if (!selectedMatches(form.external_level_reference, state.formFilters.external)) return false;
    return selectedAcademicMatches(form, family, state.formFilters.academic);
  }

  function renderWord(openFilter = "") {
    const detail = state.detail; if (!detail) return;
    const family = detail.family, selected = exactForm(detail), filter = normalized(state.formFilter);
    const selectedEvidence = wordFormBadges(selected, "Listed");
    const overallBadge = blank(family.overall_frequency_order) ? "Unranked" : badge(integer(family.overall_frequency_order));
    const hkBadge = badge(rankBand(family.current_hk_frequency_rank, family.current_hk_frequency_band));
    const forms = detail.forms.filter(form => (!filter || normalized(form.form).includes(filter)) && formPassesFilters(form, family));
    const tierTotals = Object.fromEntries(FORM_TIER_DEFINITIONS.map(definition => [definition.key, detail.forms.filter(form => formTier(form) === definition.key).length]));
    const tierTables = FORM_TIER_DEFINITIONS.filter(definition => tierTotals[definition.key] > 0).map(definition => formTierTable(definition, forms.filter(form => formTier(form) === definition.key), tierTotals[definition.key], selected, family)).join("");
    const formFilterOptions = {
      hk: [family.current_hk_frequency_band || "No record"],
      first: [...distinct(detail.forms.map(form => form.first_seen_hk_textbooks)), ...(detail.forms.some(form => blank(form.first_seen_hk_textbooks)) ? ["No record"] : [])],
      external: distinct(detail.forms.map(form => form.external_level_reference)),
      academic: ["AWL", "MSVL", ...MSVL_ORDER],
    };
    const fromPassage = state.wordReturn?.view === "check";
    const actions = `<div class="word-card-actions"><div class="word-action-buttons"><button class="primary selected-add" data-add-selected>Add to selected words</button><div class="feedback-word-actions"><button type="button" data-feedback-kind="rating" data-feedback-word="true">Rate this word</button><button type="button" data-feedback-kind="report" data-feedback-word="true">Report a problem</button></div></div></div>`;
    $("#word-workspace").innerHTML = `
      <article class="selected-word-card">
        <header class="word-card-head">
          <div class="word-card-identity"><div class="word-title-line"><h1 id="word-view-title">${shown(selected?.form || state.selectedForm)}</h1>${familyListBadges(family, true)}</div><p class="identity-line">Word family: <strong>${esc(family.display_family)}</strong></p>${globalThis.HKELE_DICTIONARY_LOOKUP.link(selected?.form || state.selectedForm)}</div>
          ${fromPassage ? "" : actions}
        </header>
        ${fromPassage ? '<div class="word-passage-actions">' + actions + '</div>' : ""}
        <div class="word-card-evidence">
          <section class="word-evidence-group" aria-labelledby="word-teaching-title"><h2 id="word-teaching-title">Teaching records</h2><div class="evidence-grid">
            ${evidenceItem("US grade reference", selectedEvidence.external)}
            ${evidenceItem("Academic Word List (AWL)", selectedEvidence.awl)}
            ${evidenceItem("Middle School Vocabulary List (MSVL)", selectedEvidence.msvl)}
          </div></section>
          <section class="word-evidence-group" aria-labelledby="word-parts-title"><h2 id="word-parts-title">Word parts</h2><div class="evidence-grid">
            ${evidenceItem("Greek/Latin root", selectedEvidence.root)}
            ${evidenceItem("Root meaning", selectedEvidence.meaning)}
            ${evidenceItem("Prefix", selectedEvidence.prefix)}
            ${evidenceItem("Suffix", selectedEvidence.suffix)}
          </div></section>
          <section class="word-evidence-group word-family-frequency" aria-labelledby="word-frequency-title"><h2 id="word-frequency-title">Family frequency</h2><div class="evidence-grid">
            ${evidenceItem("Overall family rank", overallBadge)}
            ${evidenceItem("HK family rank / band", hkBadge)}
          </div>        <details class="level-note"><summary>Frequency details</summary>
          <p>Counts show how often this word family occurs in each source. The combined frequency score determines the overall rank. The General frequency value uses the Zipf scale, where higher values mean more frequent use.</p>
          <div class="evidence-grid summary-grid">
            ${evidenceItem("Combined frequency score", shown(blank(family.overall_frequency_value) ? null : Number(family.overall_frequency_value).toFixed(3)))}
            ${evidenceItem("General frequency (Zipf scale)", shown(family.bawf_family_zipf))}
            ${evidenceItem("Occurrences in educational materials", integer(family.educational_tokens))}
            ${evidenceItem("Occurrences in ICE-HK", integer(family.ice_hk_tokens))}
            ${evidenceItem("Occurrences in GloWbE-HK", integer(family.glowbe_hk_tokens))}
            ${evidenceItem("Occurrences in NOW-HK news", integer(family.now_hk_tokens))}
          </div>

        </details></section>
        </div>
      </article>
      <div data-textbook-examples></div><div data-word-origins></div><div data-lexical-uses></div>
      <section class="family-forms">
        <div class="form-table-heading"><div><p class="eyebrow">Word family</p><h2>Explore word forms</h2><span class="shown-count">Showing ${forms.length.toLocaleString()} of ${detail.forms.length.toLocaleString()} forms</span></div>
        <div class="form-table-controls"><label>Filter forms<input id="form-filter" value="${esc(state.formFilter)}" placeholder="Type part of a word"></label><button id="clear-form-filter">Reset all</button></div></div>
        <section class="form-filter-bar" aria-label="Filter word forms"><h3>Filter word forms</h3><div class="form-evidence-filters" aria-label="Filter word information">
          <div id="form-filter-external">${multiFilterMarkup("external", "US grade reference", formFilterOptions.external, state.formFilters.external)}</div>
          <div id="form-filter-academic">${multiFilterMarkup("academic", "AWL / MSVL", formFilterOptions.academic, state.formFilters.academic)}</div>
        </div>
        </section><div class="form-tiers">${tierTables}</div>
        <details class="level-note"><summary>How to read the word information</summary><p>US grade references and AWL / MSVL records apply to the selected word form.</p><p>The Academic Word List (AWL) contains 570 word families frequent across academic texts, excluding West’s 2,000-word General Service List.</p><p>A dash means no recorded value. <button type="button" data-teacher-help="columns">About these columns</button></p></details>
      </section>`;
    globalThis.HKELE_TEXTBOOK_EXAMPLES.mount($("[data-textbook-examples]"), family.baseword_key, selected?.normalized_form || state.selectedForm);
    void globalThis.HKELE_LEXICAL_USES?.mount($("[data-lexical-uses]"), selected?.normalized_form || state.selectedForm, family.baseword_key);
    void window.HKELE_WORD_ORIGINS?.mount($("[data-word-origins]"), family.baseword_key, selected?.form || state.selectedForm, family.data_version, selected?.normalized_form);
    window.dispatchEvent(new CustomEvent("hkele-word-feedback-context", { detail: { word: selected?.form || state.selectedForm, family: family.display_family, familyKey: family.baseword_key } }));
    const sourceLabel = state.wordReturn?.view === "check" ? "Check a text" : state.wordReturn?.view === "list" ? "Selected words" : "Find words";
    const checkedForm = selected?.form || state.selectedForm;
    if (state.wordReturn?.view === "check" && globalThis.HKELE_TEXT_WORKSPACE.wordOccurrences(state.textAudit, checkedForm).length) {
      $(".word-card-actions").insertAdjacentHTML("beforeend", '<button type="button" data-word-occurrences>View all occurrences</button>');
      $("[data-word-occurrences]").addEventListener("click", () => textWorkspace.openOccurrences(checkedForm));
    }
    if (sourceLabel === "Check a text") textWorkspace.mountPassageContext?.($(".word-card-actions"), checkedForm, state.reviewOccurrence, true);
    $("[data-add-selected]").addEventListener("click", () => addToList(family, selected?.form || state.selectedForm, sourceLabel));
    $$('[data-select-form]').forEach(button => button.addEventListener("click", () => {
      state.selectedForm = detail.forms.find(form => form.form_key === button.dataset.selectForm)?.form || state.selectedForm;
      renderWord();
      const title = $("#word-view-title");
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      window.scrollTo({top:0, behavior:"instant"});
    }));
    $$('[data-add-form]').forEach(button => button.addEventListener("click", () => addToList(family, detail.forms.find(form => form.form_key === button.dataset.addForm)?.form || family.display_family, sourceLabel)));
    [["external", "#form-filter-external"], ["academic", "#form-filter-academic"]].forEach(([key, selector]) => {
      bindMultiFilter($(selector), state.formFilters[key], () => renderWord(key));
    });
    if (openFilter) $(`[data-filter-details="${openFilter}"]`)?.setAttribute("open", "");
    $("#form-filter").addEventListener("input", event => { state.formFilter = event.target.value; renderWord(); $("#form-filter")?.focus(); });
    $("#clear-form-filter").addEventListener("click", () => {
      state.formFilter = ""; Object.values(state.formFilters).forEach(values => values.clear()); renderWord();
    });
  }

  function createLessonItem(family, index) {
    return {data_version:family.data_version, baseword_key:family.baseword_key, display_family:family.display_family, set_membership:family.set_membership,
      overall_frequency_order:family.overall_frequency_order, overall_frequency_value:family.overall_frequency_value,
      general_evidence_status:family.general_evidence_status, general_zipf:family.bawf_family_zipf,
      educational_tokens:family.educational_tokens, ice_hk_tokens:family.ice_hk_tokens,
      glowbe_hk_tokens:family.glowbe_hk_tokens, now_hk_tokens:family.now_hk_tokens,
      hk_corpus_frequency_rank:family.current_hk_frequency_rank, hk_corpus_frequency_band:family.current_hk_frequency_band,
      selected_forms:[], order:index + 1, depth:"Notice", teaching_focus:"", notes:"", connections:""};
  }
  function addToList(family, word, sourceLabel = "Find words") {
    workspace.rememberUndo();
    const merged = lesson.mergeSelections(state.selected, [{family, selectedForms:[word || family.display_family], sourceLabel}], createLessonItem);
    state.selected = merged.items;
    const saved = saveList();
    toast(saved ? `${word || family.display_family} added to selected words.` : `${word || family.display_family} added on this page. Save or export your changes.`);
  }
  async function addFamilyByKey(key) {
    const row = state.rows.find(item => item.baseword_key === key);
    if (row) addToList(row, row.display_family);
    else try { const lessonId = state.library.activeId; const detail = await json(`/families/${encodeURIComponent(key)}`); if (state.library.activeId === lessonId) addToList(detail.family, detail.family.display_family); } catch (error) { toast("We couldn't complete that action. Please try again."); }
  }
  function updateListCount() {
    const count=lesson.wordCount(state.selected);
    $("#list-count").textContent=count;
    $('.nav-button[data-view="list"]').hidden = count === 0 && state.view !== "list";
    $("#saved-lists-entry").hidden = count > 0 || !state.library.lessons.some(item => lesson.wordCount(item.items) > 0);
    $("#view-home .home-tasks").classList.add("two-tasks");
  }

  async function refreshSelectedFromDatabase() {
    if (!state.selected.length) return;
    const lessonId = state.library.activeId, editVersion = state.lessonEditVersion;
    const refreshed = await Promise.all(state.selected.map(async item => {
      try {
        if(item.record_type === "compound") return globalThis.HKELE_COMPOUND_TEACHING.refresh(item,await window.HKELE_COMPOUNDS.lookup(item.expression.normalizedExpression));
        if (globalThis.HKELE_LESSON_DATA_REFRESH.identityApplies && !globalThis.HKELE_LESSON_DATA_REFRESH.identityApplies(item, globalThis.HKELE_IDENTITY_MIGRATION?.dataVersion)) return {...item, data_review_status:"Saved word kept — its family has changed. Please check it in Find words."};
        const detail = await json(`/families/${encodeURIComponent(item.baseword_key)}?view=all`);
        return globalThis.HKELE_LESSON_DATA_REFRESH.refresh(item, detail);
      } catch { return {...item, data_review_status:"Saved selection kept — reconnect to check its word details."}; }
    }));
    if (lessonId !== state.library.activeId || editVersion !== state.lessonEditVersion) return;
    state.selected = refreshed;
    saveList();
  }

  // Display expansions only. These never assign a family or change coverage.
  const contractionDescriptions = globalThis.HKELE_CONTRACTION_DESCRIPTIONS;
  function contractionDescription(item) {
    const key = String(item.display_word || item.surface || "").replace(/[\u2018\u2019]/g, "'").toLowerCase();
    return Object.hasOwn(contractionDescriptions, key) ? contractionDescriptions[key] : null;
  }
  async function checkText() {
    const source = $("#text-input").value;
    const request = ++state.textRequest;
    $("#check-message").textContent="";
    $("#check-button").disabled=true; $("#check-button").textContent="Checking…";
    try {
      const scan = HKELE_TOKENIZER.scanTeacherText(source, 500), occurrences = scan.occurrences;
      if (scan.excluded_spans.some(span => span.mixed_scripts)) throw new Error("MIXED_SCRIPT_WORD");
      if (!occurrences.length) throw new Error("EMPTY_TEXT");
      const data = await json("/occurrences/resolve", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({occurrences,source})});
      if (request !== state.textRequest || $("#text-input").value !== source) return;
      data.occurrences=data.occurrences.map(globalThis.HKELE_TEXT_PRIMARY.primary);
      state.textAudit = data.occurrences;
      state.checkedText = source;
      state.textScopeNotice = scan.excluded_spans.length ? "Chinese and other non-Latin text stays in your passage but is not included in word counts or list comparisons." : "";
      textWorkspace.render({reset:true}); textWorkspace.reveal("#checked-reader");
    } catch (error) {
      if (request !== state.textRequest) return;
      textWorkspace.hideResults();
      $("#check-message").textContent = error.message === "MIXED_SCRIPT_WORD" ? "Add spaces between English words and adjoining Chinese or other non-Latin text, then check again." : error.message === "EMPTY_TEXT" ? "No English words found. Paste or type some English text to check." : error.message?.startsWith("The technical limit is") ? "Check up to 500 words at a time. Split a longer passage into sections." : "We couldn't check this text. Check the text and your connection, then try again.";
    } finally {
      if (request === state.textRequest) {$("#check-button").disabled=false;$("#check-button").textContent="Check text";}
    }
  }

  function clearTextWorkspace() {
    state.textRequest += 1;
    state.checkedText = null; state.textScopeNotice = "";
    state.textAudit = [];
    textWorkspace.resetLessonContext();
    $("#check-message").textContent = "";
    $("#check-button").disabled = false;
    $("#check-button").textContent = "Check text";
    $("#text-input").value = "";
    $("#text-count").textContent = "0 characters";
    textWorkspace.hideResults();
  }

  function renderList() { workspace.renderList(); }
  function exportItems() { return [...state.selected].sort((a,b) => a.order-b.order).map(item => ({teacher_order:item.order, record_type:item.record_type || "family", expression:item.expression, word_family:item.record_type === "compound" ? "" : item.display_family, selected_forms:[...item.selected_forms], status:item.record_type === "compound" ? globalThis.HKELE_COMPOUND_UI.label(item.expression) : statusLabel(item.set_membership), overall_frequency_rank:item.overall_frequency_order, overall_score:item.overall_frequency_value, general_availability:item.general_evidence_status === "UNAVAILABLE_NOT_ZERO" || blank(item.general_zipf) ? "" : "Available", general_zipf:item.general_zipf, educational_tokens:item.educational_tokens, ice_hk_tokens:item.ice_hk_tokens, glowbe_hk_tokens:item.glowbe_hk_tokens, now_hk_tokens:item.now_hk_tokens, hk_corpus_frequency_rank:item.hk_corpus_frequency_rank, hk_corpus_frequency_band:item.hk_corpus_frequency_band, teaching_depth:item.depth, teacher_notes:item.notes, semantic_notes:item.connections, lesson_title:state.lessonTitle, teaching_plan:lesson.focusLabel(item.teaching_focus), source_labels:(item.source_labels || []).join(" | "), data_version:item.data_version || "2026-09-14-package67-v1", saved_selection_status:item.data_review_status || ""})); }
  function download(name, type, content) { const blob = content instanceof Blob ? content : new Blob([content], {type}); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href=url; link.download=name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 500); }
  const csvCell = value => `"${String(value ?? "").replaceAll('"','""')}"`;
  function lessonExportRows() {
    const headers=["Lesson","Order","Selected word","Teaching plan","Teaching notes","Related words or example","Word family","Added from","Word list","Overall family rank","HK family rank","HK family frequency band","Previous teaching depth","Family key","Overall score","General availability","General Zipf","Educational tokens","ICE-HK tokens","GloWbE-HK tokens","NOW-HK tokens","Data version","Saved selection status"];
    const items=[...state.selected].sort((a,b)=>a.order-b.order);
    const rows=exportItems().flatMap((item,index)=>item.selected_forms.map(form=>[item.lesson_title,index+1,form,item.teaching_plan,item.teacher_notes,item.semantic_notes,item.word_family,item.source_labels,item.status,item.overall_frequency_rank,item.hk_corpus_frequency_rank,item.hk_corpus_frequency_band,item.teaching_depth,items[index].record_type === "compound" ? "" : items[index].baseword_key,item.overall_score,item.general_availability,item.general_zipf,item.educational_tokens,item.ice_hk_tokens,item.glowbe_hk_tokens,item.now_hk_tokens,item.data_version,item.saved_selection_status]));
    if(items.some(item=>item.record_type === "compound")) {
      headers.push("Record type","Expression ID","Compound data version");
      const sources=items.flatMap(item=>item.selected_forms.map(()=>item));
      rows.forEach((row,index)=>row.push(sources[index].record_type === "compound" ? globalThis.HKELE_COMPOUND_UI.label(sources[index].expression) : "Word family",sources[index].expression?.expressionId || "",sources[index].expression?.sourceVersion || ""));
    }
    return [headers,...rows];
  }
  function exportCsv() { download("HK-ELE_Teaching_List.csv","text/csv;charset=utf-8",lessonExportRows().map(row=>row.map(csvCell).join(",")).join("\r\n")); }
  function exportMarkdown() {
    const clean=value=>String(value || "").replace(/\r?\n/g," ");
    const rows=exportItems();
    const body=rows.map((item,index)=>`${index+1}. ${clean(item.selected_forms.join(", "))} — ${item.record_type === "compound" ? globalThis.HKELE_COMPOUND_UI.label(item.expression) : clean(item.word_family)}${item.expression ? `\n   - Expression ID: ${item.expression.expressionId}\n   - Compound data version: ${item.expression.sourceVersion}` : ""}\n   - Teaching plan: ${item.teaching_plan}\n   - Notes: ${clean(item.teacher_notes) || "—"}\n   - Related words or example: ${clean(item.semantic_notes) || "—"}\n   - Added from: ${clean(item.source_labels) || "—"}\n   - Previous teaching depth: ${clean(item.teaching_depth) || "—"}${item.saved_selection_status ? `\n   - ${clean(item.saved_selection_status)}` : ""}`).join("\n\n");
    download("HK-ELE_Teaching_List.md","text/markdown;charset=utf-8",`# Teaching List\n\nLesson: ${clean(state.lessonTitle)}\n\n${body}\n`);
  }
  async function exportExcel() {
    try {
      if (!window.HKELE_XLSX) throw new Error("Excel export is not available.");
      const rows = lessonExportRows();
      const teacherColumns = new Set(["Order", "Selected word", "Teaching notes", "Word family", "Word list", "Overall family rank", "HK family rank", "HK family frequency band"]);
      if (state.selected.some(item => item.connections?.trim())) teacherColumns.add("Related words or example");
      const keep = rows[0].map((label,index) => teacherColumns.has(label) ? index : -1).filter(index => index >= 0);
      const teacherRows = rows.map(row => keep.map(index => row[index]));
      window.HKELE_XLSX.download(teacherRows, "HK-ELE-Selected-Words.xlsx");
    } catch { toast("We couldn't export your list. Please try again."); }
  }

  function bind() {
    bindBrowseFilters();
    $$(".nav-button").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
    $("#open-word-downloads").addEventListener("click", () => { syncDownloadChoices(); $("#word-downloads").showModal(); });
    $("#download-list-choice").addEventListener("change",syncDownloadChoices);
    $("#change-word-view").addEventListener("click", () => {
      const familiar = globalThis.HKELE_WORD_VIEW.get() === "familiar";
      changeBrowseWordForms(familiar ? "all" : "familiar");
    });
    $("#use-all-forms").addEventListener("click", () => changeBrowseWordForms("all"));
    $("#sort-select").addEventListener("change", event => {
      if (state.familySearch) { state.familySearch.sort=event.target.value; renderFamilySearch(); return; }
      clearAiForManualBrowseChange(); state.sort=event.target.value; state.page=1; loadFamilies();
    });
    $("#page-size").addEventListener("change", event => { state.pageSize=Number(event.target.value); state.page=1; loadFamilies(); });
    $("#prev-page").addEventListener("click", () => { if(state.page>1){state.page-=1;loadFamilies();} });
    $("#next-page").addEventListener("click", () => { state.page+=1;loadFamilies(); });
    $("#browse-search-form").addEventListener("submit", event => { event.preventDefault(); searchWordFamily("frequency-desc", {reveal:true}); });
    $("#browse-search").addEventListener("input", () => clearFamilySearch(false));
    $("#saved-lists-entry").addEventListener("click", () => { showView("list"); $(".lesson-context-controls").open = true; $("#active-lesson").focus(); });
    $("#back-to-browse").addEventListener("click", returnFromWord);
    $("#text-input").addEventListener("input", event => {
      $("#text-count").textContent=`${event.target.value.length.toLocaleString()} characters`;
      state.textRequest += 1;
      $("#check-button").disabled=false; $("#check-button").textContent="Check text";
      $("#check-message").textContent=""; textWorkspace.hideResults();
    });
    $("#check-button").addEventListener("click", checkText);
    $("#clear-text").addEventListener("click", clearTextWorkspace);
    $("#coverage-list").addEventListener("change", event => {
      state.coverageTarget = event.target.value;
      textWorkspace.syncComparisonTarget();
    });
    $("#coverage-outside").addEventListener("click",textWorkspace.showOutsideList);
    $("#clear-list").addEventListener("click", () => { if(state.selected.length && !confirm("Remove all words from this lesson?")) return; workspace.rememberUndo(); state.selected=[]; saveList(); renderList(); });
    $("#export-xlsx").addEventListener("click", exportExcel);
    window.addEventListener("popstate", restoreNavigation);
    window.addEventListener("hashchange", restoreNavigation);
  }

  function viewFromAddress() {
    const target = location.hash.slice(1);
    if (views.includes(target)) return target;
    const fallback=views.includes(history.state?.hkele?.returnView) ? history.state.hkele.returnView : defaultView;
    history.replaceState(null, "", "#"+fallback);
    return fallback;
  }

  async function init() {
    buildColumnMenu(); bind(); workspace.bind(); textWorkspace.bind(); libraryUi.bind(); saveList(); updateListCount(); clearTextWorkspace();
    showView(viewFromAddress());
    await Promise.all([loadFamilies(), refreshSelectedFromDatabase()]);
    guideReady = true;
    document.dispatchEvent(new Event("hkele:guide-ready"));
  }
  const compoundUi = globalThis.HKELE_COMPOUND_UI.create({state,esc,openFamily,onChanged:()=>{saveList();updateListCount();refreshLessonContext();renderList();}});
  const workspace = globalThis.HKELE_LESSON_WORKSPACE.create({state, $, $$, esc, saveList, updateListCount, showView, openFamily, createLessonItem, contractionDescription, toast});
  const textWorkspace = globalThis.HKELE_TEXT_WORKSPACE.create({state, $, esc, openFamily, addToList, contractionDescription, compoundUi, inlineWordRecords, loadFamily:(key,form)=>json(`/families/${encodeURIComponent(key)}?retain_form=${encodeURIComponent(form)}`)});
  const libraryUi = globalThis.HKELE_LESSON_LIBRARY_UI.create({state, store:lessonStore, $, esc, saveList, renderList, exportCsv,
    refreshContext:() => { detailRequest += 1; textWorkspace.resetLessonContext(); refreshLessonContext(); }
  });
  let guideReady = false;
  // Read-only UI context for the optional first-visit guide. No data or matching rules change.
  globalThis.HKELE_WEB_GUIDE_CONTEXT = Object.freeze({read: () => ({
    ready:guideReady, view:state.view, hasDraft:$("#text-input").value.length > 0,
    hasPreviousText:state.checkedText !== null,
    hasCheckedText:state.checkedText !== null && !$("#checked-workspace").hidden,
    hasLookupInput:$("#browse-search").value.length > 0,
    lookupReady:Boolean(state.familySearch?.groups.length && !state.familySearch.loading),
    hasSavedWords:state.library.lessons.some(item => item.items.length > 0),
    inlineWordFromText:state.view === "check" && textWorkspace.hasActiveWord(),
    eligibleIds:state.textAudit.filter(item => item.status === "RESOLVED" && item.owners?.length === 1 && !item.owners[0].blocked && !item.owners[0].display_blocked).map(item => item.occurrence_id),
  })});
  init().catch(error => toast("We couldn't complete that action. Please try again."));
})();
