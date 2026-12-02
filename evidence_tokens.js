(function(root) {
  "use strict";
  const subjects = [
    ["English Grammar and Writing", "english"], ["Health", "health"], ["Mathematics", "math"],
    ["Science", "science"], ["Social Studies and History", "social"],
  ];
  const subjectLabels = Object.freeze(subjects.map(([label]) => label));
  const subjectAliases = {
    english: subjectLabels[0], health:subjectLabels[1], math:subjectLabels[2], science:subjectLabels[3],
    social_and_history:subjectLabels[4], "soc/hist":subjectLabels[4], "social studies":subjectLabels[4],
    history:subjectLabels[4],
    ...Object.fromEntries(subjectLabels.map(label => [label.toLowerCase(),label])),
  };
  function msvlSubjects(...values) {
    const found = new Set();
    for (const value of values) {
      const text = String(value ?? "").replace(/^.*?MSVL:\s*/i,"").trim();
      if (/^all$/i.test(text)) return [...subjectLabels];
      for (const name of text.split(/[;,|]/)) {
        const label = subjectAliases[name.normalize("NFKC").trim().toLowerCase()];
        if (typeof label === "string") found.add(label);
      }
    }
    return subjectLabels.filter(label => found.has(label));
  }
  const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function split(value, kind) {
    if (value === null || value === undefined || String(value).trim() === "" || String(value).trim() === "—") return [];
    const text=String(value).trim();
    if (kind === "root") return text.split(/\s*[/|;·]\s*/).map(item=>item.trim()).filter(Boolean);
    if (!["meaning","affix","badge"].includes(kind)) return [text];
    const separators = kind === "badge" ? "|;" : kind === "affix" ? ",;|·/" : ",;|·";
    // Keep quoted phrases and parenthetical explanations intact; no root/gloss pairing is inferred.
    const parts=[];let start=0,depth=0,quote="";
    for(let i=0;i<text.length;i++) {
      const char=text[i];
      if(char==='"' && text[i-1]!=="\\") {quote=quote?"":'"';continue;}
      if(quote) continue;
      if(char==='('||char==='[')depth++;
      else if(char===')'||char===']')depth--;
      else if(depth===0&&separators.includes(char)) {parts.push(text.slice(start,i).trim());start=i+1;}
      if(depth<0)return [text];
    }
    if(quote||depth!==0)return [text];
    parts.push(text.slice(start).trim());
    return parts.filter(Boolean);
  }
  function chips(values,kind) {
    const items=Array.isArray(values)?values:split(values,kind);
    if(!items.length)return "—";
    return `<span class="evidence-tokens">${items.map(value=>{
      const tone=kind==='subject'?(subjects.find(([label])=>label===value)?.[1]||'subject'):kind;
      return `<span class="evidence-token token-${esc(tone)}">${esc(value)}</span>`;
    }).join("")}</span>`;
  }
  function badge(value, tone = "neutral", kind = "badge") {
    const values = Array.isArray(value) ? value.flatMap(item => split(item, kind)) : split(value, kind);
    if (!values.length) return "—";
    const badges = values.map(text => `<span class="evidence-badge tone-${esc(tone)}"><strong>${esc(text)}</strong></span>`).join("");
    return values.length === 1 ? badges : `<span class="evidence-tokens">${badges}</span>`;
  }
  function recordBadges({firstSeen, external, awl, msvl, subjects, root, meaning, prefix, suffix}, awlLabel = "AWL") {
    return {
      firstSeen: badge(firstSeen, "textbook"),
      external: badge(external, "external"),
      awl: badge(awl ? awlLabel : null, "subject"),
      msvl: chips(msvlSubjects(msvl, subjects), "subject"),
      root: chips(root, "root"),
      meaning: chips(meaning, "meaning"),
      prefix: badge(prefix, "neutral", "affix"),
      suffix: badge(suffix, "neutral", "affix"),
    };
  }
  root.HKELE_EVIDENCE_TOKENS=Object.freeze({split,chips,badge,recordBadges,subjectLabels,msvlSubjects});
})(globalThis);
