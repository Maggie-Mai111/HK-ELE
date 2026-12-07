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
    let highlights = policy.multiDefaults;
    let renderedMarks = new Map();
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
      updateWordMarks();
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
      for(const [key,id] of [["ranks","reader-hk"],["lists","reader-list-highlight"],["grades","reader-year-choice"]]) {
        const host=$("#"+id),values=highlights[key];
        host.querySelectorAll('input[type="checkbox"]').forEach(box=>box.checked=values.includes(box.value));
        const labels=key==="ranks"?policy.rankBands.filter(x=>values.includes(x.value)).map(x=>x.label):key==="lists"?policy.multiLists.filter(x=>values.includes(x.value)).map(x=>x.short):values.map(policy.gradeLabel);
        const full=key==="ranks"&&values.length===6?"All HK rank bands":labels.length>3?labels.slice(0,2).join(" + ")+" + "+(labels.length-2)+" more":labels.join(" + ")||(key==="ranks"?"No rank colours":key==="lists"?"No word-list marks":"No grade marks");
        const compact=!values.length?"None":key==="ranks"?(values.length===6?"All bands":`${values.length} ${values.length===1?'band':'bands'}`):key==="lists"?(values.length===1?labels[0]:`${values.length} lists`):(values.length<=2&&values.every(x=>Number(x)>0&&Number(x)<13)?`${values.length===1?'Grade':'Grades'} ${values.join(', ')}`:`${values.length} ${values.length===1?'grade':'grades'}`);
        host.querySelector('[data-picker-summary]').innerHTML=`<span class="picker-full">${esc(full)}</span><span class="picker-compact" aria-hidden="true">${esc(compact)}</span>`;
        host.querySelector('summary').setAttribute('aria-label',`${key==='ranks'?'HK family ranks':key==='lists'?'Word lists':'US grade reference'}: ${labels.join(', ')||'None'}`);
      }
    }
    function setHighlights(next, refresh = true) {
      highlights={ranks:[...next.ranks],lists:[...next.lists],grades:[...next.grades].sort((a,b)=>Number(a)-Number(b))};
      updateChoices();if(refresh)renderReader();
    }
    function showOutsideList() {
      setHighlights({...highlights,lists:[...highlights.lists.filter(x=>!x.startsWith("outside:")),"outside:"+state.coverageTarget]});
      reveal("#reader-mark-status");
    }
    function updateWordMarks() {
      const current=wordPanel.current(),host=$("#text-word-panel");
      host.querySelector('[data-word-marks]')?.remove();
      const marks=renderedMarks.get(current?.occurrence_id);if(!marks?.lists.length)return;
      const box=document.createElement('section');box.dataset.wordMarks='';box.className='word-mark-memberships';
      box.innerHTML='<h3>Marked word lists</h3>'+marks.lists.map(x=>`<span class="word-list-mark-label" style="--list-colour:${x.colour}">${esc(x.label)}</span>`).join('');
      host.querySelector('[data-inline-context]').insertAdjacentElement('afterend',box);
    }
    function renderReader() {
      const coverage=root.HKELE_COVERAGE_LISTS,counts={rank:0,list:0,year:0};renderedMarks=new Map();
      $("#passage-words").innerHTML=segments(state.checkedText||"",state.textAudit).map(part=>{
        if(!part.item)return esc(part.text);
        const item=part.item,owner=item.status==="RESOLVED"&&item.owners.length===1&&!item.owners[0].blocked&&!item.owners[0].display_blocked?item.owners[0]:null,form=owner?.matched_form_evidence;
        const marks=policy.multiMarks(highlights,{rank:owner?.current_hk_frequency_rank,cpb:state.cpbTokens.has(wordKey(item.surface)),awl:form?.awl,msvl:form?.msvl,usGrade:form?.external_level_reference,membership:Object.fromEntries(["90","95","98"].map(t=>[t,coverage.occurrenceInList(item,t)]))});
        renderedMarks.set(item.occurrence_id,marks);
        if(marks.rank)counts.rank++;if(marks.lists.length)counts.list++;if(marks.year)counts.year++;
        const style=(marks.rank?`background-color:${marks.rank.background};color:${marks.rank.foreground};`:"")+(marks.lists.length?`--list-underline:${policy.underlineStyle(marks.lists)};`:"");
        const description=[marks.rank&&`HK ranks ${marks.rank.label}`,...marks.lists.map(x=>x.label),marks.year&&`US grade reference: ${form.external_level_reference}`].filter(Boolean).join('; ');
        return `<button type="button" class="passage-word${marks.rank?' reader-rank-mark':''}${marks.year?' class-year-mark':''}${marks.lists.length?' has-list-marks':''}" style="${style}" data-reader-word="${esc(item.occurrence_id)}" data-marked-lists="${esc(marks.lists.map(x=>x.value).join(' '))}" aria-description="${esc(description)}" aria-label="${esc(item.surface)}">${esc(part.text)}</button>`;
      }).join('');
      $("#passage-words").querySelectorAll('[data-reader-word]').forEach(button=>button.addEventListener('click',()=>{const item=state.textAudit.find(x=>x.occurrence_id===button.dataset.readerWord);if(item)openOccurrence(item);}));
      wordPanel.highlight();updateWordMarks();
      const bands=policy.rankBands.filter(x=>highlights.ranks.includes(x.value)),lists=policy.multiLists.filter(x=>highlights.lists.includes(x.value));
      const label=highlights.grades.map(policy.gradeLabel).join(', ');
      $("#reader-mark-summary").innerHTML=[['Colours',counts.rank,bands.length],['Underlines',counts.list,lists.length],['Boxes',counts.year,highlights.grades.length]].map(([title,count,active])=>`<span class="applied-layer"><b>${title}:</b> ${active?count+(count===1?' word':' words'):'Off'}</span>`).join('');
      $("#reader-legend").innerHTML=bands.map(x=>`<span style="background-color:${x.background};color:${x.foreground}">${x.label}</span>`).join('')+lists.map(x=>`<span class="list-legend" style="--list-colour:${x.colour}">${esc(x.short)}</span>`).join('')+(label?`<span class="class-year-mark">US: ${esc(label)}</span>`:'');
    }
    function hideResults() {
      $("#view-check").classList.remove("has-checked-text");
      $("#checked-workspace").hidden = true; $("#check-compose").hidden = false;
      $("#return-checked").hidden = state.checkedText === null;
      if (dialog.open) dialog.close();
      resizeEditor();
    }
    function render({reset = false} = {}) {
      if (reset) {
        resetLessonContext();
        $("#passage-coverage .comparison-help").open = false;
        setHighlights(policy.multiDefaults, false);
      }
      $("#view-check").classList.add("has-checked-text");
      $("#text-scope-notice").textContent = state.textScopeNotice || "";
      $("#text-scope-notice").hidden = !state.textScopeNotice;
      $("#check-compose").hidden=true; $("#checked-workspace").hidden=false;
      $("#check-message").textContent="";
      const wordCount = state.textAudit.length;
      const familyCount = new Set(state.textAudit.filter(item=>item.status==="RESOLVED" && item.owners?.length===1).map(item=>item.owners[0].baseword_key)).size;
      $("#reader-word-count").textContent = `${wordCount} ${wordCount===1?"word":"words"} · ${familyCount} ${familyCount===1?"family":"families"}`;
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
      for(const [key,id,options] of [
        ['ranks','reader-hk',policy.rankBands.map(x=>({...x,colour:x.background}))],
        ['lists','reader-list-highlight',policy.multiLists],
        ['grades','reader-year-choice',Array.from({length:13},(_,i)=>({value:String(i),label:policy.gradeLabel(i)}))]
      ]) {
        const host=$('#'+id),menu=host.querySelector('.highlight-options');
        menu.innerHTML=(key==='ranks'?'<button type="button" data-select-all>All HK rank bands</button>':'')+options.map(x=>`<label><input type="checkbox" value="${esc(x.value)}">${x.colour?`<span aria-hidden="true" class="picker-swatch ${key==='lists'?'line-swatch':''}" style="--swatch:${x.colour}"></span>`:''}<span>${esc(x.label)}</span></label>`).join('')+'<button type="button" data-clear-selection>Clear selection</button>';
        menu.addEventListener('change',event=>{if(event.target.type!=='checkbox')return;let selected=[...menu.querySelectorAll('input:checked')].map(x=>x.value);if(key==='lists'&&event.target.checked&&event.target.value.startsWith('outside:'))selected=selected.filter(x=>!x.startsWith('outside:')||x===event.target.value);setHighlights({...highlights,[key]:selected});});
        menu.querySelector('[data-clear-selection]').addEventListener('click',()=>setHighlights({...highlights,[key]:[]}));
        menu.querySelector('[data-select-all]')?.addEventListener('click',()=>setHighlights({...highlights,ranks:policy.rankBands.map(x=>x.value)}));
        host.addEventListener('toggle',()=>{if(host.open)document.querySelectorAll('[data-highlight-picker]').forEach(x=>{if(x!==host)x.open=false;});});
        host.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();host.open=false;host.querySelector('summary').focus({preventScroll:true});}});
      }
      document.addEventListener('click',event=>document.querySelectorAll('[data-highlight-picker][open]').forEach(x=>{if(!x.contains(event.target))x.open=false;}));
      $("#reader-plain").addEventListener("click",()=>setHighlights(policy.multiPlain));
      $("#reader-defaults").addEventListener("click",()=>setHighlights(policy.multiDefaults));
      setHighlights(policy.multiDefaults,false);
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
