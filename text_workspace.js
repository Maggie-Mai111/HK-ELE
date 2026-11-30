(function (root) {
  "use strict";
  function segments(text, occurrences) {
    const parts = []; let cursor = 0;
    for (const item of [...occurrences].sort((a, b) => a.start_offset - b.start_offset || a.end_offset - b.end_offset)) {
      const start = item.start_offset, end = item.end_offset;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < cursor || end <= start || end > text.length) continue;
      if (start > cursor) parts.push({text:text.slice(cursor, start)});
      const surface = text.slice(start, end);
      parts.push({text:surface, ...(surface === item.surface ? {item} : {})}); cursor = end;
    }
    if (cursor < text.length) parts.push({text:text.slice(cursor)});
    return parts;
  }
  const wordKey = value => String(value || "").normalize("NFKC").toLocaleLowerCase().replace(/[’‘ʼ＇]/g, "'");
  function wordOccurrences(occurrences, surface) {
    const key = wordKey(surface);
    return occurrences.filter(item => wordKey(item.surface) === key);
  }
  function occurrenceExcerpt(text, item) {
    const start = item.start_offset, end = item.end_offset;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > text.length || text.slice(start, end) !== item.surface)
      return {before:"", word:item.surface, after:""};
    const left = Math.max(0, start - 70), right = Math.min(text.length, end + 70);
    return {before:(left ? "…" : "") + text.slice(left, start), word:text.slice(start,end), after:text.slice(end,right) + (right < text.length ? "…" : "")};
  }
  // Short context for the side card only; original offsets and the full occurrences view are unchanged.
  function inlineExcerpt(text, item) {
    const excerpt = occurrenceExcerpt(text, item);
    const boundaries = [...excerpt.before.matchAll(/[.!?]\s+|\n+/g)];
    const last = boundaries.at(-1);
    const before = last ? excerpt.before.slice(last.index + last[0].length) : excerpt.before;
    const end = /[.!?](?=\s|$)|\n/.exec(excerpt.after);
    return {before, word:excerpt.word, after:end ? excerpt.after.slice(0,end.index + (end[0] === "\n" ? 0 : 1)) : excerpt.after};
  }
  function comparisonDisplay(counts) {
    return {...root.HKELE_READER_POLICY.comparison(counts.included, counts.total), outsideHidden:counts.outside === 0};
  }
  function create({state, $, esc, openFamily, addToList, contractionDescription, compoundUi, loadFamily, inlineWordRecords}) {
    const policy = root.HKELE_READER_POLICY;
    let highlights = policy.defaults;
    const editor = $("#text-input");
    const composer = $("#check-compose");
    function resizeEditor() {
      if (!editor.clientWidth) return;
      const border = editor.offsetHeight - editor.clientHeight;
      editor.style.height = "0px";
      editor.style.height = `${editor.scrollHeight + border}px`;
    }
    const dialog = document.createElement("dialog");
    dialog.className = "text-word-dialog"; dialog.setAttribute("aria-labelledby", "text-word-title");
    document.body.appendChild(dialog);
    function reveal(id) {
      const node = $(id), headerHeight = $(".site-header")?.getBoundingClientRect().height || 0;
      const anchor=id==="#checked-reader" ? $("#view-check") : node;
      window.scrollTo({top:Math.max(0,window.scrollY+anchor.getBoundingClientRect().top-headerHeight-16),behavior:"smooth"});
      node.focus({preventScroll:true});
    }
    const wordPanel = root.HKELE_TEXT_WORD_PANEL.create({state, $, esc, loadFamily, openFamily, addToList, mountPassageContext, openOccurrences, contractionDescription, inlineWordRecords});
    function openOccurrence(item, locate = false, focus = true) {
      if(item.status === "REGISTERED_EXPRESSION" && item.expression && compoundUi) {
        wordPanel.clear();
        const host=compoundUi.open(item.expression,"Check a text");
        if(host)mountPassageContext(host.querySelector("[data-compound-context]"),item.surface,item);
        return;
      }
      wordPanel.open(item, {locate, focus});
    }
    function mountPassageContext(host, surface, selectedItem = state.reviewOccurrence, before = false) {
      if (!host || !selectedItem || wordKey(selectedItem.surface) !== wordKey(surface)) return;
      if (!state.textAudit.some(item => item.occurrence_id === selectedItem.occurrence_id)) return;
      const inline = host.hasAttribute("data-inline-context");
      const box = document.createElement("section");
      box.className = "passage-context";
      const excerpt = (inline ? inlineExcerpt : occurrenceExcerpt)(state.checkedText || "", selectedItem);
      box.innerHTML = `<p>${inline ? '<span class="inline-context-label">In your text</span>' : "<strong>In your text</strong> "}${esc(excerpt.before)}<mark>${esc(excerpt.word)}</mark>${esc(excerpt.after)}</p>`;
      if (before) host.insertAdjacentElement("beforebegin", box); else host.replaceChildren(box);
    }
    function renderComparison() {
      const counts = root.HKELE_COVERAGE_LISTS.summarize(state.textAudit, state.coverageTarget);
      const display = comparisonDisplay(counts);
      $("#passage-coverage-value").textContent = display.value;
      $("#coverage-outside").hidden = display.outsideHidden;
      $("#coverage-outside").textContent = display.outsideLabel;
    }
    function syncComparisonTarget() {
      renderComparison();
      if (highlights.list === "outside") renderReader();
    }
    function openOccurrences(surface) {
      const occurrences = wordOccurrences(state.textAudit, surface);
      dialog.innerHTML = `<header class="word-dialog-heading"><h2 id="text-word-title">“${esc(surface)}” in your text</h2><button type="button" data-reader-close aria-label="Close occurrences">Close</button></header><div class="word-dialog-body"><p>${occurrences.length} ${occurrences.length === 1 ? "occurrence" : "occurrences"}</p><div class="occurrences-list">${occurrences.map((item,index) => {const excerpt=occurrenceExcerpt(state.checkedText || "",item);return `<article><p class="hint">Occurrence ${index + 1}</p><p>${esc(excerpt.before)}<mark>${esc(excerpt.word)}</mark>${esc(excerpt.after)}</p><button data-occurrence-open="${index}">View ${esc(item.surface)}</button></article>`;}).join("")}</div></div>`;
      dialog.querySelector("[data-reader-close]").addEventListener("click", () => dialog.close());
      dialog.querySelectorAll("[data-occurrence-open]").forEach(button => button.addEventListener("click", () => {
        const item = occurrences[Number(button.dataset.occurrenceOpen)]; dialog.close(); openOccurrence(item, true);
      }));
      if (!dialog.open) dialog.showModal();
    }
    function setHighlights(next, refresh = true) {
      highlights = next;
      $("#reader-list-highlight").value = next.list;
      $("#reader-hk").value = next.rank;
      $("#reader-common").checked = next.cpb;
      if (refresh) renderReader();
    }
    function showOutsideList() {
      setHighlights({...highlights,list:"outside",classYear:undefined});
      reveal("#checked-reader");
    }
    function renderReader() {
      const target = policy.listForCoverage(highlights.list, state.coverageTarget);
      const classAction = $("#reader-class-highlight");
      classAction.disabled = !$("#reader-class-year").value;
      classAction.textContent = policy.classYearAction($("#reader-class-year").value, Boolean(highlights.classYear));
      const coverage = root.HKELE_COVERAGE_LISTS;
      let highlighted = 0;
      $("#passage-words").innerHTML = segments(state.checkedText || "", state.textAudit).map(part => {
        if (!part.item) return esc(part.text);
        const item = part.item;
        const owner = item.status === "RESOLVED" && item.owners.length === 1 && !item.owners[0].blocked && !item.owners[0].display_blocked ? item.owners[0] : null;
        const form = owner?.matched_form_evidence;
        const marks = policy.marks(highlights, {
          rank:owner?.current_hk_frequency_rank, cpb:state.cpbTokens.has(wordKey(item.surface)),
          inList:coverage.occurrenceInList(item,target), awl:form?.awl, msvl:form?.msvl, firstSeen:form?.first_seen_hk_textbooks
        });
        if (marks.list) highlighted++;
        const rankStyle = marks.rank ? ` style="background-color:${marks.rank.background};color:${marks.rank.foreground}"` : "";
        const box = highlights.classYear && marks.list;
        const markStyle = marks.list ? (box ? " class-year-mark" : " list-highlight") : "";
        const classDescription = box ? ` aria-description="${esc(policy.markLabel(highlights,target))}"` : "";
        return `<button type="button" class="passage-word${marks.rank ? " reader-rank-mark" : ""}${markStyle}${marks.cpb ? " is-common" : ""}"${rankStyle}${classDescription} data-reader-word="${esc(item.occurrence_id)}" aria-label="${esc(item.surface)}">${esc(part.text)}</button>`;
      }).join("");
      $("#passage-words").querySelectorAll("[data-reader-word]").forEach(button => button.addEventListener("click", () => {
        const item = state.textAudit.find(row => row.occurrence_id === button.dataset.readerWord);
        if (item) openOccurrence(item);
      }));
      wordPanel.highlight();
      const bands = policy.rankBands.filter(band => highlights.rank === "all" || highlights.rank === band.value);
      const markLabel = policy.markLabel(highlights, target);
      const list = markLabel && (highlights.classYear || highlights.list !== "none")
        ? `<span class="${highlights.classYear ? "class-year-mark" : "list-highlight"}">${esc(markLabel)} · ${highlighted} ${highlights.classYear ? "boxed" : "marked"}</span>` : "";
      $("#reader-legend").innerHTML = (bands.length ? "<span>HK family ranks</span>" : "")
        + bands.map(band => `<span style="background-color:${band.background};color:${band.foreground}">${band.label}</span>`).join("")
        + list + (highlights.cpb ? '<span class="is-common">CPB100 · dotted underline</span>' : "");
    }
    function hideResults() {
      $("#checked-workspace").hidden = true; $("#check-compose").hidden = false;
      $("#return-checked").hidden = state.checkedText === null;
      if (dialog.open) dialog.close();
      resizeEditor();
    }
    function render({reset = false} = {}) {
      if (reset) {
        resetLessonContext();
        $("#reader-highlight-controls").open = false;
        $("#passage-coverage").open = false;
        $("#reader-class-year").value = "";
        setHighlights(policy.defaults, false);
      }
      $("#check-compose").hidden=true; $("#checked-workspace").hidden=false;
      $("#check-message").textContent="";
      $("#reader-word-count").textContent = `${state.textAudit.length} words · ${new Set(state.textAudit.filter(item=>item.status==="RESOLVED" && item.owners?.length===1).map(item=>item.owners[0].baseword_key)).size} families`;
      renderReader();
      renderComparison();
      const active = root.HKELE_TEXT_WORD_PANEL.retainedOccurrence(state.textAudit,wordPanel.current());
      if(active)openOccurrence(active,false,false);else wordPanel.clear();
    }
    function bind() {
      $("#edit-checked-text").addEventListener("click",()=>{hideResults(); $("#text-input").focus();});
      $("#return-checked").addEventListener("click",()=>{
        if (state.checkedText === null) return;
        state.textRequest += 1; $("#check-button").disabled=false; $("#check-button").textContent="Check text";
        $("#text-input").value=state.checkedText; $("#text-count").textContent=`${state.checkedText.length} characters`; render(); reveal("#checked-reader");
      });
      let previousWidth = 0;
      new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (width !== previousWidth) {
          previousWidth = width;
          resizeEditor();
        }
      }).observe(composer);
      $("#reader-hk").replaceChildren(...policy.rankOptions.map(({value,label}) => new Option(label,value)));
      $("#reader-list-highlight").replaceChildren(...policy.listOptions.map(({value,label}) => new Option(label,value)));
      $("#reader-hk").value = highlights.rank;
      $("#reader-list-highlight").value = highlights.list;
      $("#reader-hk").addEventListener("change", event=>setHighlights({...highlights,rank:event.target.value}));
      $("#reader-list-highlight").addEventListener("change", event=>setHighlights({...highlights,list:event.target.value,classYear:undefined}));
      const classYearSelect = $("#reader-class-year");
      classYearSelect.replaceChildren(...policy.classYears.map(({value,label}) => new Option(label,value)));
      classYearSelect.addEventListener("change", event => {
        if (highlights.classYear) setHighlights({...highlights,classYear:event.target.value || undefined});
        else renderReader();
      });
      $("#reader-class-highlight").addEventListener("click", () => {
        const year = classYearSelect.value;
        if (year) setHighlights({...highlights,list:"none",classYear:highlights.classYear ? undefined : year});
      });
      $("#reader-common").addEventListener("change", event=>setHighlights({...highlights,cpb:event.target.checked}));
      $("#reader-plain").addEventListener("click",()=>setHighlights(policy.plain));
      $("#reader-defaults").addEventListener("click",()=>setHighlights(policy.defaults));
    }
    function resetLessonContext() {
      wordPanel.clear();
      state.reviewOccurrence = null;
    }
    return {bind, render, hideResults, resizeEditor, refreshActions:wordPanel.refreshActions, reveal, resetLessonContext,
      openOccurrences, mountPassageContext, showOutsideList, syncComparisonTarget, hasActiveWord:wordPanel.hasActiveWord};
  }
  root.HKELE_TEXT_WORKSPACE = Object.freeze({segments, wordOccurrences, occurrenceExcerpt, inlineExcerpt, comparisonDisplay, create});
})(globalThis);
