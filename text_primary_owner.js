(function(root){
 function primary(item){
  const owners=item.owners||[];
  const candidates=owners.filter(o=>!o.blocked&&!o.display_blocked&&o.matched_form_evidence?.lexical_binding_status==="CURRENT_PRIMARY_AGGREGATE_WITH_SOURCE_BRANCHES"&&o.matched_form_evidence?.lookup_only===0);
  const chosen=candidates.length===1&&owners.every(o=>o===candidates[0]||o.matched_form_evidence?.lookup_only===1)?candidates[0]:null;
  return {...item,word_view:"all",...(chosen?{status:"RESOLVED",source_owners:owners,owners:[{...chosen,word_view:"all"}]}:{owners:owners.map(o=>({...o,word_view:"all"}))})};
 }
 root.HKELE_TEXT_PRIMARY=Object.freeze({primary});
})(globalThis);
