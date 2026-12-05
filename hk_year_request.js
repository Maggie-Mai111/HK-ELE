/* Only complete, unambiguous HK textbook-year requests are resolved locally.
   Additional conditions and ambiguous class-suitability requests stay with AI. */
(function (root) {
  "use strict";
  const stages = ["P1","P2","P3","P4","P5","P6","S1","S2","S3","S4","S5","S6"];
  const year = "(?:p\\s*[1-6]|s\\s*[1-6]|f\\.?\\s*[1-6]|primary\\s+[1-6]|secondary\\s+[1-6]|form\\s+[1-6])";
  const pattern = new RegExp("^(?:please\\s+)?(?:(?:find|show|list)(?:\\s+me)?\\s+)?(?:words|word forms)\\s+(?:(?:first\\s+(?:seen|observed|recorded|appearing))(?:\\s+in\\s+(?:(?:hk|hong kong)\\s+)?(?:english\\s+)?textbooks)?|in\\s+(?:(?:hk|hong kong)\\s+)?(?:english\\s+)?textbooks)\\s+(in|at|by|before|after|from|no later than)\\s+(" + year + ")(?:\\s+(only|or later|or earlier)|\\s+to\\s+("+year+"))?$", "i");
  function canonical(text) {
    const number = text.match(/[1-6]/)[0];
    return (/^(p|primary)/i.test(text) ? "P" : "S") + number;
  }
  function interpret(query) {
    const text = String(query).normalize("NFKC").trim().replace(/[.!?]$/, "").replace(/\s+/g," ");
    const match = pattern.exec(text);
    if (!match) return null;
    const operator=match[1].toLowerCase(), stage=canonical(match[2]), modifier=(match[3]||"").toLowerCase();
    if (!/\bfirst\s+(seen|observed|recorded|appearing)\b/i.test(text) && !["by","no later than"].includes(operator)) return null;
    const end=match[4] ? canonical(match[4]) : null, index=stages.indexOf(stage);
    if ((end && operator!=="from") || (modifier && !["in","at","from"].includes(operator))) return null;
    const filters={scope:"full",limit:25,sort:"overall"};
    if (end) {
      if (index>stages.indexOf(end)) return null;
      filters.earliestObservedFrom=stage; filters.earliestObservedTo=end;
    } else if (modifier==="or later" || (operator==="from" && !modifier)) filters.earliestObservedFrom=stage;
    else if (modifier==="or earlier" || operator==="by" || operator==="no later than") filters.earliestObservedTo=stage;
    else if (operator==="before") { if(index===0)return null; filters.earliestObservedTo=stages[index-1]; }
    else if (operator==="after") { if(index===stages.length-1)return null; filters.earliestObservedFrom=stages[index+1]; }
    else { filters.earliestObservedFrom=stage; filters.earliestObservedTo=stage; }
    return {status:"ready",summary:"HK English textbook first-seen records",requestedScope:null,filters,clarifyingQuestion:null,warnings:[]};
  }
  if (typeof module!=="undefined" && module.exports) module.exports={interpret};
  else root.HKELE_HK_YEAR_REQUEST={interpret};
})(globalThis);
