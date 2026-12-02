(function (root) {
  "use strict";
  const DATA_VERSION = "2026-11-27-final-integration-v1";
  const VERSION = "spelling-frequency-20261105-v1";
  const DATA_ROOT = `data/word-forms/${VERSION}/`;
  const MANIFEST_HASH = "13539a3a733579f02dcffa8b5359681a7283811c66260ac30be26aaa7208c324";
  const normalize = value => String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/[’‘ʼ＇]/g, "'");
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  function frequency(record) {
    const parts = [count(record?.[0]), count(record?.[1])].filter(value => value !== null);
    return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  }
  function sortedForms(forms, query, records = {}, sort = "frequency-desc") {
    const target = normalize(query);
    return forms.map(form => ({form, isSearch: normalize(form.form) === target || normalize(form.normalized_form) === target,
      frequency: frequency(records[form.normalized_form])})).sort((a, b) => {
      if (a.isSearch !== b.isSearch) return a.isSearch ? -1 : 1;
      if (sort === "az" || sort === "za") return (sort === "za" ? -1 : 1) * normalize(a.form.form).localeCompare(normalize(b.form.form), "en");
      if (a.frequency === null || b.frequency === null) {
        if (a.frequency !== b.frequency) return a.frequency === null ? 1 : -1;
      } else if (a.frequency !== b.frequency) return (sort === "frequency-asc" ? 1 : -1) * (a.frequency - b.frequency);
      return normalize(a.form.form).localeCompare(normalize(b.form.form), "en");
    });
  }
  function previewForms(rows, key, showAll = false) {
    if (showAll || !root.HKELE_WORD_VIEW?.familiarForm) return rows;
    const preferred = rows.filter(row => row.isSearch || root.HKELE_WORD_VIEW.familiarForm(key, row.form.normalized_form || row.form.form));
    return preferred.length ? preferred : rows.slice(0, 1);
  }
  // Search presentation only: keep every accepted relation without changing text analysis.
  function searchCandidates(result) {
    const candidates = new Map();
    for (const [list, alternative] of [[result.owners || [], false], [result.alternatives || [], true]]) {
      for (const owner of list) {
        if (owner.blocked || owner.display_blocked || candidates.has(owner.baseword_key)) continue;
        candidates.set(owner.baseword_key, {...owner, searchAlternative:alternative});
      }
    }
    return [...candidates.values()];
  }
  function classifySearchGroup(owner, detail, query) {
    const evidence = owner.matched_form_evidence;
    // The compact search index can omit flags. Read the exact form's full record.
    const matchedForm = detail.forms.find(form => evidence?.form_key && form.form_key === evidence.form_key)
      || detail.forms.find(form => form.form === evidence?.form)
      || detail.forms.find(form => normalize(form.form) === normalize(query));
    const classes = owner.match_classes || [];
    const useReason = owner.searchAlternative || classes.includes('SECONDARY_RECORDED_READING')
      ? 'alternative-recorded-use'
      : matchedForm?.lookup_only === 1 || classes.includes('CONDITIONAL_LOOKUP_ONLY')
        ? 'lookup-only' : 'primary';
    return {matchedForm, otherUse:useReason !== 'primary', useReason};
  }
  function compareSearchGroups(a, b) {
    return Number(a.otherUse) - Number(b.otherUse)
      || (a.family.overall_frequency_order ?? Infinity) - (b.family.overall_frequency_order ?? Infinity)
      || a.family.display_family.localeCompare(b.family.display_family, 'en');
  }
  function bucket(key) {
    let h = 2166136261;
    for (const byte of new TextEncoder().encode(key)) h = Math.imul(h ^ byte, 16777619) >>> 0;
    return h % 128;
  }
  function createReader(fetcher = (...args) => root.fetch(...args)) {
    let manifestPromise;
    const cache = new Map();
    const hash = async bytes => Array.from(new Uint8Array(await root.crypto.subtle.digest("SHA-256", bytes)), n => n.toString(16).padStart(2, "0")).join("");
    async function getBytes(name) {
      const response = await fetcher(DATA_ROOT + name + "?v=" + MANIFEST_HASH.slice(0,16), {cache:"force-cache"});
      if (!response.ok) throw new Error("Word frequencies could not be loaded.");
      return response.arrayBuffer();
    }
    async function manifest() {
      manifestPromise ??= (async () => {
        const text = new TextDecoder("utf-8", {fatal:true}).decode(await getBytes("manifest.json"));
        if (await hash(new TextEncoder().encode(text.replace(/\r\n/g, "\n"))) !== MANIFEST_HASH) throw new Error("Please reload the word frequencies.");
        const value = JSON.parse(text);
        if (value.dataVersion !== DATA_VERSION || value.version !== VERSION || value.buckets !== 128) throw new Error("Please reload the word frequencies.");
        return value;
      })().catch(error => {manifestPromise = null; throw error;});
      return manifestPromise;
    }
    async function load(key) {
      const name = `${String(bucket(key)).padStart(3, "0")}.json.gz`;
      if (!cache.has(name)) cache.set(name, (async () => {
        const meta = await manifest(), bytes = await getBytes(name);
        if (await hash(bytes) !== meta.files[name]) throw new Error("Please reload the word frequencies.");
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
        const data = JSON.parse(await new Response(stream).text());
        if (data.dataVersion !== DATA_VERSION || data.version !== VERSION) throw new Error("Please reload the word frequencies.");
        return data.families;
      })().catch(error => {cache.delete(name); throw error;}));
      return (await cache.get(name))[key] || {};
    }
    return Object.freeze({load, manifest});
  }
  // An old request must not replace a newer query, scope, or page navigation.
  function createRequestGate() {
    let ticket = 0;
    return {next:() => ++ticket, cancel:() => ++ticket, current:value => value === ticket};
  }
  root.HKELE_WORD_FAMILY_RESULTS = Object.freeze({normalize, frequency, sortedForms, previewForms, searchCandidates, classifySearchGroup, compareSearchGroups, bucket, createReader, createRequestGate});
})(globalThis);
