(function (root) {
  "use strict";
  const escape = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function url(word) {
    const form = typeof word === "string" ? word.trim() : "";
    if (!form) return "";
    try {
      return "https://en.wiktionary.org/wiki/" + encodeURIComponent(form.replace(/\s+/g, "_")).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase()) + "#English";
    } catch { return ""; }
  }
  function link(word) {
    const href = url(word);
    return href ? `<a class="dictionary-lookup" href="${escape(href)}" target="_blank" rel="noopener noreferrer" aria-label="${escape(`Meaning of ${word.trim()} in Wiktionary (opens in a new tab)`)}">Meaning in Wiktionary <span aria-hidden="true">↗</span></a>` : "";
  }
  root.HKELE_DICTIONARY_LOOKUP = Object.freeze({url, link});
})(globalThis);
