/* Reject identifiable partial interpretations. This is not a general language parser. */
(function (root) {
  "use strict";
  const stages = ["P1","P2","P3","P4","P5","P6","S1","S2","S3","S4","S5","S6"];
  const retired = query => /\b[PS]\s*[1-6]\b|\b(?:primary|secondary|form)\s+[1-6]\b|[小中][一二三四五六1-6]|(?:textbook|教材).*(?:year|grade|年级|年級)|first\s+(?:seen|observed|recorded)\s+(?:by|in|at|before|after)/i.test(String(query).normalize("NFKC"));
  const retiredResult = query => ({status:"unsupported",summary:/[\u3400-\u9fff]/.test(query)?"教材年级是来源记录，不用于筛词。可在词语详情的 Textbook examples 查看出处。":"Textbook years are source records, not search filters. See Textbook examples in word details.",filters:null,clarifyingQuestion:null,warnings:[]});
  function guard(query, result) {
    if (retired(query) || result.filters?.earliestObservedFrom || result.filters?.earliestObservedTo) return retiredResult(query);
    if (result.status !== "ready" || !result.filters) return result;
    const text = String(query).normalize("NFKC").trim();
    const chinese = /[\u3400-\u9fff]/.test(text);
    const reject = (status, english, translated) => ({
      ...result, status, filters: null, summary: chinese ? translated : english,
      clarifyingQuestion: status === "needs_clarification"
        ? (chinese ? "请重新说明这些条件，再检查搜索条件。" : "Please restate these conditions and review the search again.") : null,
      warnings: [],
    });
    // A warning must not authorize a search that knowingly omits a requested condition.
    const notes = [result.summary, ...(result.warnings || [])].join(" ");
    if (/\b(?:not supported|unsupported|cannot be (?:applied|filtered|isolated)|searching (?:by .+ )?only)\b|不支持|不支援|無法(?:篩選|筛选)|无法(?:筛选|篩選)/i.test(notes))
      return reject("unsupported", "Some requested conditions cannot be searched. Please revise the request.", "有些条件无法用于搜索，请修改要求。");
    // Guard clear CEFR-qualified vocabulary requests even if the provider omits the warning.
    if (/\b(?:[ABC][12])(?:[- ]level)?\s+words\b|\bwords\s+(?:at|of)\s+(?:CEFR\s+)?[ABC][12]\b|\bCEFR\s+(?:level\s+)?[ABC][12]\b|[ABC][12]\s*(?:级|級|水平)/i.test(text))
      return reject("unsupported", "CEFR levels are not recorded here. Please remove that condition.", "这里没有 CEFR 等级资料，请移除这项条件。");
    if (result.filters.msvlSubjects?.length > 1 && /\bMSVL\b|Middle School Vocabulary List/i.test(text)
        && /\bboth\b.+\band\b|同时|同時/i.test(text))
      return reject("unsupported", "Search the MSVL subjects separately; matching both is not supported.", "请分别搜索 MSVL 学科；目前不支持必须同时属于两个学科的条件。");
    if (/\b(?:outside|not (?:on|in)|excluding(?: words (?:on|in))?)\s+(?:the\s+)?(?:90|95|98)\s*%\s*(?:word\s*)?list\b|(?:90|95|98)\s*%\s*(?:词表|詞表|名单|名單)(?:之外|以外)|不在\s*(?:90|95|98)\s*%/i.test(text))
      return reject("unsupported", "Excluding a percentage list is not supported in this search. Please revise the request.", "此搜索目前不支持排除某个覆盖率词表，请修改条件。");
    // Check one explicitly phrased HK bound in a compound request. Do not infer uncertain intent.
    const bounds = [...text.matchAll(/\bfirst\s+(?:seen|observed|recorded|appearing)(?:\s+in\s+(?:(?:HK|Hong Kong)\s+)?(?:English\s+)?textbooks)?\s+(by|before|after|in|at|no later than)\s+([PS]\s*[1-6])\b/gi)];
    if (bounds.length === 1 && !/\bnot\b|\bexcept\b|\bignore\b|\bor\s+(?:earlier|later)\b/i.test(text)) {
      const [,opRaw,yearRaw] = bounds[0], op = opRaw.toLowerCase(), year = yearRaw.replace(/\s/g, "").toUpperCase();
      const index = stages.indexOf(year), f = result.filters;
      const actualFrom = f.earliestObservedFrom || "P1", actualTo = f.earliestObservedTo || "S6";
      const from = op === "after" ? stages[index+1] : ["in","at"].includes(op) ? year : "P1";
      const to = op === "before" ? stages[index-1] : op === "after" ? "S6" : year;
      if (actualFrom !== from || actualTo !== to)
        return reject("needs_clarification", "The interpreted textbook years do not match your request. Nothing was applied.", "解释出的教材年级与要求不一致，尚未应用任何条件。");
    }
    return result;
  }
  if (typeof module !== "undefined" && module.exports) module.exports = {guard,retired,retiredResult};
  else root.HKELE_AI_REQUEST_GUARD = Object.freeze({guard,retired,retiredResult});
})(globalThis);
