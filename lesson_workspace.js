(function (root) {
  "use strict";
  function create({state, $, $$, esc, saveList, updateListCount, showView, openFamily, createLessonItem, contractionDescription, toast}) {
    const lesson = root.HKELE_LESSON;
    function rememberUndo() {
      state.undoList = JSON.parse(JSON.stringify(state.selected));
      $("#lesson-undo").classList.remove("hidden");
    }
    function forgetUndo() {state.undoList=null;$("#lesson-undo").classList.add("hidden");}
    function updateCounts() {
      const count=lesson.wordCount(state.selected);
      $("#lesson-word-count").textContent = `${count} selected ${count===1 ? "word" : "words"}`;
    }
    function renderList() {
      updateListCount(); const empty = state.selected.length === 0;
      $("#list-empty").classList.toggle("hidden", !empty); $("#list-workspace").classList.toggle("hidden", empty);
      $("#lesson-undo").classList.toggle("hidden", !state.undoList);
      updateCounts();
      root.HKELE_SELECTED_WORDS?.mount($("#list-copy-actions"),()=>state.selected);
      if (empty) { $("#list-body").innerHTML=""; return; }
      const ordered = [...state.selected].sort((a,b)=>a.order-b.order);
      $("#list-body").innerHTML = ordered.map((item,index) => `<article class="lesson-card" data-list-key="${esc(item.baseword_key)}">
        <button type="button" class="lesson-remove" data-remove-family aria-label="${esc(item.selected_forms.length === 1 ? 'Remove selected word '+item.selected_forms[0] : 'Remove selected words in the '+item.display_family+' family')}">${item.selected_forms.length===1?'Remove':'Remove entry'}</button>
        <div class="lesson-card-preview"><div class="lesson-card-heading"><span class="lesson-order">${index+1}</span><div class="lesson-form-links">${item.selected_forms.map(form=>`<button type="button" data-open-form="${esc(form)}" ${item.data_review_status ? "disabled" : ""}>${esc(form)}</button>`).join("")}</div></div><span class="hint">${item.record_type === "compound" ? esc(root.HKELE_COMPOUND_UI.label(item.expression)) : `Family: ${esc(item.display_family)}`}</span>${item.data_review_status ? `<p class="hint">${esc(item.data_review_status)}</p>` : ""}<p class="lesson-note-preview">${esc(item.notes)}</p><p class="lesson-related-preview hint">${item.connections ? `Related: ${esc(item.connections)}` : ""}</p></div>
        <details ${state.lessonOpen.has(item.baseword_key) ? "open" : ""}><summary><span class="lesson-edit-label">${state.lessonOpen.has(item.baseword_key) ? "Done" : item.notes ? "Edit note" : "Add note"}</span></summary>
        <div class="lesson-card-editor">
        <label>Teaching note (optional)<textarea class="notes" rows="2" placeholder="For example: compare reusable with disposable">${esc(item.notes)}</textarea></label>
        <details class="lesson-more"><summary>More actions</summary><details class="lesson-teaching-options"><summary>Teaching options <span class="lesson-plan-pill ${item.teaching_focus==="focus" ? "focus" : ""}" ${item.teaching_focus ? "" : "hidden"}>${lesson.focusLabel(item.teaching_focus)}</span></summary><label>Teaching focus<select class="list-focus">${lesson.focusOptions.map(([value,label])=>`<option value="${value}" ${value===(item.teaching_focus||"") ? "selected" : ""}>${label}</option>`).join("")}</select></label></details>
        <details class="lesson-related" ${item.connections ? "open" : ""}><summary>Related words or example (optional)</summary><textarea class="connections" rows="2" aria-label="Related words or example for ${esc(item.display_family)}">${esc(item.connections)}</textarea></details>
        <div class="selected-forms-list">${item.selected_forms.map(form=>`<span class="selected-form-chip">${esc(form)} <button data-remove-form="${esc(form)}" aria-label="Remove selected form ${esc(form)}">×</button></span>`).join("")}</div>
        ${item.source_labels?.length ? `<p class="hint">Added from: ${item.source_labels.map(value=>esc(value === "Teaching list" ? "Selected words" : value)).join(" · ")}</p>` : ""}${item.depth && item.depth !== "Notice" ? `<p class="hint">Previous teaching depth: ${esc(item.depth)}</p>` : ""}
        <div class="lesson-actions"><button data-move="-1" ${index===0 ? "disabled" : ""}>Move up</button><button data-move="1" ${index===ordered.length-1 ? "disabled" : ""}>Move down</button></div></details></div></details>
        </article>`).join("");
      $$('#list-body [data-list-key]').forEach(row => {
        const item = state.selected.find(value => value.baseword_key === row.dataset.listKey);
        const details = row.querySelector("details");
        details.addEventListener("toggle", () => {if(details.open)state.lessonOpen.add(item.baseword_key);else state.lessonOpen.delete(item.baseword_key);row.querySelector(".lesson-edit-label").textContent=details.open ? "Done" : item.notes ? "Edit note" : "Add note";});
        row.querySelector(".list-focus").addEventListener("change", event => {forgetUndo();item.teaching_focus=event.target.value;saveList();updateCounts();const pill=row.querySelector(".lesson-plan-pill");pill.textContent=lesson.focusLabel(item.teaching_focus);pill.hidden=!item.teaching_focus;pill.classList.toggle("focus",item.teaching_focus==="focus");});
        row.querySelector(".notes").addEventListener("input", event => { forgetUndo();item.notes=event.target.value;saveList();row.querySelector(".lesson-note-preview").textContent=item.notes; });
        row.querySelector(".connections").addEventListener("input", event => {forgetUndo();item.connections=event.target.value;saveList();row.querySelector(".lesson-related-preview").textContent=item.connections ? `Related: ${item.connections}` : "";});
        row.querySelectorAll("[data-open-form]").forEach(button=>button.addEventListener("click",()=>openFamily(item.baseword_key,button.dataset.openForm)));
        row.querySelectorAll("[data-move]").forEach(button=>button.addEventListener("click",()=>{
          const index=ordered.indexOf(item),target=index+Number(button.dataset.move);if(target<0||target>=ordered.length)return;
          rememberUndo();[ordered[index],ordered[target]]=[ordered[target],ordered[index]];state.selected=ordered.map((entry,index)=>({...entry,order:index+1}));saveList();renderList();
        }));
        row.querySelector("[data-remove-family]").addEventListener("click", () => {rememberUndo(); state.selected=state.selected.filter(value=>value!==item); saveList();renderList();});
        row.querySelectorAll("[data-remove-form]").forEach(button=>button.addEventListener("click",()=>{
          rememberUndo();item.selected_forms=item.selected_forms.filter(form=>form!==button.dataset.removeForm);
          if(!item.selected_forms.length)state.selected=state.selected.filter(value=>value!==item);saveList();renderList();
        }));
      });
    }
    function bind() {
      $$("[data-lesson-view]").forEach(button=>button.addEventListener("click",()=>showView(button.dataset.lessonView)));
      $("#undo-lesson").addEventListener("click",()=>{if(!state.undoList)return;state.selected=state.undoList;state.undoList=null;saveList();renderList();});
    }
    return {renderList, bind, rememberUndo};
  }
  root.HKELE_LESSON_WORKSPACE = {create};
})(globalThis);
