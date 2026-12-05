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
    const {included, total, outside, percent} = counts;
    return {
      value: total ? `${included} of ${total} ${total === 1 ? "word" : "words"} on this list (${Number(percent.toFixed(1))}%)` : "No words to count.",
      outsideLabel: `Highlight ${outside} ${outside === 1 ? "word" : "words"} outside this list`,
      outsideHidden: outside === 0,
    };
  }
  function create({state, $, esc, openFamily, addToList, contractionDescription, compoundUi, loadFamily, inlineWordRecords}) {
    const policy = root.HKELE_READER_POLICY;
    let highlights = policy.layerDefaults;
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
      updateChoices();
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
    function updateChoices() {
      const option = $("#reader-list-highlight").querySelector('[value="outside"]');
      if (option) option.textContent = `Outside the HK-ELE ${state.coverageTarget}% list`;
      const select=$("#reader-list-highlight");select.querySelector('[value="outside-applied"]')?.remove();
      if (highlights.list==="outside" && highlights.outsideTarget!==state.coverageTarget) {
        const applied=new Option(`Outside the HK-ELE ${highlights.outsideTarget}% list`,"outside-applied");applied.disabled=true;select.append(applied);select.value="outside-applied";
      } else select.value=highlights.list;
      $("#reader-year-match").hidden = highlights.yearSource === "none";
      const yearLabel = highlights.yearSource === "hk" ? highlights.hkYear : highlights.usGrade === "0" ? "Kindergarten" : "Grade " + highlights.usGrade;
      $("#year-only-label").textContent = yearLabel + " only";
      $("#year-later-label").textContent = yearLabel + " or later";
    }
    function setHighlights(next, refresh = true) {
      highlights = {...next};
      $("#reader-hk").value = next.rank;
      $("#reader-list-highlight").value = next.list;
      $("#reader-year-choice").value = next.yearSource === "hk" ? "hk:" + next.hkYear : next.yearSource === "us" ? "us:" + next.usGrade : "none";
      $("input[name=year-match][value=" + next.yearMatch + "]").checked = true;
      updateChoices();
      if (refresh) renderReader();
    }
    function showOutsideList() {
      setHighlights({...highlights,list:"outside",outsideTarget:state.coverageTarget});
      reveal("#reader-mark-status");
    }
    function renderReader() {
      const target = highlights.list === "outside" ? highlights.outsideTarget : policy.listForCoverage(highlights.list, state.coverageTarget);
      const coverage = root.HKELE_COVERAGE_LISTS;
      const counts={rank:0,list:0,year:0};
      $("#passage-words").innerHTML = segments(state.checkedText || "", state.textAudit).map(part => {
        if (!part.item) return esc(part.text);
        const item = part.item;
        const owner = item.status === "RESOLVED" && item.owners.length === 1 && !item.owners[0].blocked && !item.owners[0].display_blocked ? item.owners[0] : null;
        const form = owner?.matched_form_evidence;
        const marks = policy.layerMarks(highlights, {
          rank:owner?.current_hk_frequency_rank, cpb:state.cpbTokens.has(wordKey(item.surface)),
          inList:coverage.occurrenceInList(item,target), awl:form?.awl, msvl:form?.msvl, firstSeen:form?.first_seen_hk_textbooks, usGrade:form?.external_level_reference
        });
        for(const key of Object.keys(counts)) if(marks[key]) counts[key]++;
        const rankStyle = marks.rank ? ` style="background-color:${marks.rank.background};color:${marks.rank.foreground}"` : "";
        const descriptions=[marks.rank && `HK ranks ${marks.rank.label}`,marks.list && policy.layerListLabel(highlights),marks.year && policy.layerYearLabel(highlights)].filter(Boolean).join("; ");
        return `<button type="button" class="passage-word${marks.rank ? " reader-rank-mark" : ""}${marks.year ? " class-year-mark" : ""}${marks.list ? " is-common" : ""}"${rankStyle}${descriptions ? ` aria-description="${esc(descriptions)}"` : ""} data-reader-word="${esc(item.occurrence_id)}" aria-label="${esc(item.surface)}">${esc(part.text)}</button>`;
      }).join("");
      $("#passage-words").querySelectorAll("[data-reader-word]").forEach(button => button.addEventListener("click", () => {
        const item = state.textAudit.find(row => row.occurrence_id === button.dataset.readerWord);
        if (item) openOccurrence(item);
      }));
      wordPanel.highlight();
      const bands = policy.rankBands.filter(band => highlights.rank === "all" || highlights.rank === band.value);
      const countText = (count,active) => active ? ` · ${count} ${count===1 ? "word" : "words"}${count===0 ? " (no matches)" : ""}` : "";
      const label=highlights.list==="cpb" ? "CPB100" : policy.layerListLabel(highlights);
      const rankLabel=policy.rankOptions.find(x=>x.value===highlights.rank)?.label;
      $("#reader-mark-summary").innerHTML = `<span class="applied-layer" data-applied-layer="rank"><b>Colours:</b> ${esc(rankLabel)}${countText(counts.rank,highlights.rank!=="off")}</span>`
        + `<span class="applied-layer" data-applied-layer="list"><b>Underlines:</b> ${esc(label)}${countText(counts.list,highlights.list!=="none")}</span>`
        + `<span class="applied-layer" data-applied-layer="year"><b>Boxes:</b> ${esc(policy.layerYearLabel(highlights))}${countText(counts.year,highlights.yearSource!=="none")}</span>`;
      $("#reader-legend").innerHTML = (bands.length ? "<span>HK family ranks</span>" : "")
        + bands.map(band => `<span style="background-color:${band.background};color:${band.foreground}">${band.label}</span>`).join("")
        + (highlights.list!=="none" ? `<span class="is-common">${esc(label)} · dotted underline</span>` : "")
        + (highlights.yearSource!=="none" ? `<span class="class-year-mark">${esc(policy.layerYearLabel(highlights))} · boxed</span>` : "");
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
        $("#passage-coverage .comparison-help").open = false;
        setHighlights(policy.layerDefaults, false);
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
      $("#reader-list-highlight").replaceChildren(...policy.layerListOptions.map(({value,label}) => new Option(label,value)));
      const years = $("#reader-year-choice");
      years.replaceChildren(new Option("No year marks", "none"));
      for (const [label, choices] of [
        ["US grade reference", Array.from({length:13},(_,i)=>[i ? "US · Grade " + i : "US · Kindergarten","us:"+i])]
      ]) {
        const group = document.createElement("optgroup");group.label=label;
        group.append(...choices.map(([label,value])=>new Option(label,value)));years.append(group);
      }
      years.addEventListener("change",()=>{
        const [source,value]=years.value.split(":");
        setHighlights({...highlights,yearSource:source,hkYear:source==="hk"?value:"",usGrade:source==="us"?value:"",yearMatch:source!=="none"&&highlights.yearSource===source?highlights.yearMatch:"only"});
      });
      $("#reader-hk").addEventListener("change",()=>setHighlights({...highlights,rank:$("#reader-hk").value}));
      $("#reader-list-highlight").addEventListener("change",()=>{
        const list=$("#reader-list-highlight").value;
        setHighlights({...highlights,list,...(list==="outside"?{outsideTarget:state.coverageTarget}:{})});
      });
      document.querySelectorAll("input[name=year-match]").forEach(input=>input.addEventListener("change",()=>setHighlights({...highlights,yearMatch:input.value})));
      $("#reader-plain").addEventListener("click",()=>setHighlights(policy.layerPlain));
      $("#reader-defaults").addEventListener("click",()=>setHighlights(policy.layerDefaults));
      setHighlights(policy.layerDefaults,false);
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
