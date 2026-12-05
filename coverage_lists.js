(function(root) {
  "use strict";
  const labels = Object.freeze({"90":"HK-ELE 90% list","95":"HK-ELE 95% list","98":"HK-ELE 98% list"});
  const lists = {get "98"(){return {label:labels["98"],families:root.HKELE_COVERAGE_98.sources[root.HKELE_WORD_VIEW?.get()||"all"].families};},get "90"(){return {label:labels["90"],families:root.HKELE_WORD_VIEW?.counts()["90"]??1625};},get "95"(){return {label:labels["95"],families:root.HKELE_WORD_VIEW?.counts()["95"]??2767};}};
  const familyView = family => family?.word_view === "familiar" ? "familiar" : "all";
  function inFamily(family,target="90") {
    if(!family)return false;
    const view=familyView(family);
    if(target==="98")return Object.hasOwn(root.HKELE_COVERAGE_98.members[view],family.baseword_key);
    if(target==="90")return family.candidate_member===true||family.candidate_member===1;
    const rank=family.overall_frequency_order;
    return typeof rank==="number"&&Number.isInteger(rank)&&rank>=1&&rank<=(root.HKELE_WORD_VIEW_DATA?.counts?.[view]?.["95"] ?? (view === "all" ? 2767 : 2805));
  }
  function inForm(owner,target="90") {return inFamily(owner,target)&&owner?.matched_form_evidence?.coverage_member===1&&(target!=="98"||root.HKELE_COVERAGE_98.members[familyView(owner)][owner.baseword_key].includes(String(owner.matched_form_evidence.normalized_form||owner.matched_form_evidence.form||"").normalize("NFKC").trim().toLowerCase()));}
  function occurrenceInList(item,target="90") {return item.status==="RESOLVED"&&item.owners?.length===1&&inForm(item.owners[0],target);}
  function summarize(items,target="90") {const included=items.filter(item=>occurrenceInList(item,target)).length;return {total:items.length,included,outside:items.length-included,percent:items.length?100*included/items.length:null};}
  const familyMemberships = family => ["90", "95", "98"].filter(target => inFamily(family, target));
  root.HKELE_COVERAGE_LISTS={labels,lists,inFamily,inForm,occurrenceInList,summarize,familyMemberships};
})(globalThis);
