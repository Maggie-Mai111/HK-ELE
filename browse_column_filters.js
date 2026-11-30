(function (root) {
  "use strict";
  const stages = ["P1","P2","P3","P4","P5","P6","S1","S2","S3","S4","S5","S6"];
  const scopes = [["full","All entries"],["core","90% core list"],["core95","95% core list"],["core98","98% core list"]];
  const hkBands = [["HK Top 1k","HK Top 1,000"],["HK Top 2k","HK Top 2,000"],["HK Top 3k","HK Top 3,000"],
    ["HK Top 5k","HK Top 5,000"],["HK Top 10k","HK Top 10,000"],["HK 10k+","HK 10,001 and above"]];
  const missing = "@none";
  const options = values => values.map(value => [value,value]);
  const absent = label => [missing,label];
  const fields = {
    family:{kind:"text",short:"Word family",input:"Part of the family name"},
    status:{kind:"choice",short:"Word list",choices:()=>scopes},
    overall:{kind:"range",short:"Overall rank"},
    hk:{kind:"rankBand",short:"HK rank",choices:()=>hkBands},
    first_seen:{kind:"choice",short:"HK textbooks",choices:()=>[...options(stages),absent("No HK textbook record")]},
    external:{kind:"choice",short:"US grade",choices:()=>[...options(root.HKELE_EDUCATION_FILTERS.US_REFERENCE_LABELS),absent("No US grade reference")]},
    academic:{kind:"choice",short:"AWL",choices:()=>[["listed","Listed"],absent("No AWL record")]},
    subjects:{kind:"choice",short:"MSVL",choices:()=>[["any","Any recorded subject"],...options(root.HKELE_EVIDENCE_TOKENS.subjectLabels),absent("No MSVL record")]},
    root:{kind:"text",short:"Root",input:"Recorded root",placeholder:"For example, struct"},
    root_meaning:{kind:"text",short:"Root meaning",input:"Part of the root meaning",placeholder:"For example, build"},
    prefix:{kind:"text",short:"Prefix",input:"Recorded prefix",placeholder:"For example, re"},
    suffix:{kind:"text",short:"Suffix",input:"Recorded suffix",placeholder:"For example, ness"},
  };
  const norm = value => String(value ?? "").normalize("NFKC").trim().toLowerCase();
  const gradeChoice = (value,choices) => choices.find(([key]) => key === value)?.[1];
  function clean(key, raw) {
    const field = fields[key];
    if (!field || key === "status") return undefined;
    if (field.kind === "choice") return gradeChoice(raw,field.choices()) ? raw : undefined;
    if (field.kind === "text") return String(raw ?? "").trim().slice(0,120) || undefined;
    const rank = value => {
      if (value == null || value === "") return undefined;
      const number = Number(value);
      if (!Number.isSafeInteger(number) || number < 1) throw new Error("Enter ranks as whole numbers of 1 or more.");
      return number;
    };
    const min = rank(raw?.min), max = rank(raw?.max);
    if (min !== undefined && max !== undefined && min > max) throw new Error("Maximum rank must be at least the minimum rank.");
    const band = key === "hk" && gradeChoice(raw?.band,hkBands) ? raw.band : undefined;
    return min === undefined && max === undefined && !band ? undefined : {min,max,band};
  }
  function validated(input) {
    return Object.fromEntries(Object.keys(fields).flatMap(key => {
      const value = clean(key,input?.[key]);
      return value === undefined ? [] : [[key,value]];
    }));
  }
  function describe(key,value) {
    const field = fields[key];
    if (field.kind === "choice") return gradeChoice(value,field.choices());
    if (field.kind === "text") return value;
    const order = value.min === value.max ? (value.min?.toLocaleString() || "")
      : value.min !== undefined && value.max !== undefined ? `${value.min.toLocaleString()}–${value.max.toLocaleString()}`
      : value.min !== undefined ? `From ${value.min.toLocaleString()}` : `Up to ${value.max.toLocaleString()}`;
    return [order,gradeChoice(value.band,hkBands)].filter(Boolean).join(" · ");
  }
  const formKeys = ["first_seen","external","academic","subjects","root","root_meaning","prefix","suffix"];
  const needsForms = filters => formKeys.some(key => filters[key] !== undefined);
  const inRank = (num,filter) => (filter.min === undefined && filter.max === undefined) ||
    (Number.isInteger(num) && (filter.min === undefined || num >= filter.min) && (filter.max === undefined || num <= filter.max));
  function familyMatches(family,filters) {
    return (!filters.family || norm(family.display_family).includes(norm(filters.family)))
      && (!filters.overall || inRank(family.overall_frequency_order,filters.overall))
      && (!filters.hk || (inRank(family.current_hk_frequency_rank,filters.hk)
        && (!filters.hk.band || family.current_hk_frequency_band === filters.hk.band)));
  }
  function formMatches(form,filters,wordParts) {
    if (form.lookup_only) return false;
    if (filters.first_seen && !((form.first_seen_hk_textbooks || missing) === filters.first_seen)) return false;
    if (filters.external && !((form.external_level_reference || missing) === filters.external)) return false;
    if (filters.academic && (form.awl === true || form.awl === 1 || form.awl === "1") !== (filters.academic === "listed")) return false;
    if (filters.subjects) {
      const subjects = root.HKELE_EVIDENCE_TOKENS.msvlSubjects(form.msvl);
      if (filters.subjects === missing ? subjects.length : filters.subjects === "any" ? !subjects.length : !subjects.includes(filters.subjects)) return false;
    }
    if (filters.root || filters.root_meaning || filters.prefix || filters.suffix) {
      const parts = wordParts(form);
      const affix = text => norm(text).replace(/^[-–—]+|[-–—]+$/g,"");
      const hasPart = (record, wanted) => String(record ?? "").split(/[|;,·/]+/).some(value => affix(value) === affix(wanted) && affix(wanted));
      if (filters.root && !hasPart(parts.root,filters.root)) return false;
      if (filters.root_meaning && !norm(parts.meaning).includes(norm(filters.root_meaning))) return false;
      if (filters.prefix && !hasPart(parts.prefix,filters.prefix)) return false;
      if (filters.suffix && !hasPart(parts.suffix,filters.suffix)) return false;
    }
    return true;
  }
  root.HKELE_BROWSE_COLUMN_FILTERS = Object.freeze({fields,scopes,clean,validated,describe,needsForms,familyMatches,formMatches});
})(globalThis);
