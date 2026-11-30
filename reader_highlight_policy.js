(function (root) {
  "use strict";
  const defaults = Object.freeze({list: "none", rank: "all", cpb: true});
  const plain = Object.freeze({list: "none", rank: "off", cpb: false});
  const rankBands = Object.freeze([
    {value:"rank1", start:1, end:1000, label:"1–1,000", background:"#e1f0e7", foreground:"#145b3d"},
    {value:"rank2", start:1001, end:2000, label:"1,001–2,000", background:"#fff0cb", foreground:"#744800"},
    {value:"rank3", start:2001, end:3000, label:"2,001–3,000", background:"#e4effa", foreground:"#234b73"},
    {value:"rank4", start:3001, end:5000, label:"3,001–5,000", background:"#f8e9ef", foreground:"#773d58"},
    {value:"rank5", start:5001, end:10000, label:"5,001–10,000", background:"#ecece5", foreground:"#54543b"},
    {value:"rank6", start:10001, end:29887, label:"10,001–29,887", background:"#e9e5fb", foreground:"#4a3787"},
  ]);
  const listOptions = Object.freeze([
    {value:"none", label:"No word list"}, {value:"90", label:"90% core list"},
    {value:"95", label:"95% core list"}, {value:"98", label:"98% core list"},
    {value:"outside", label:"Outside the selected list"}, {value:"awl", label:"Academic Word List (AWL)"},
    {value:"msvl", label:"Middle School Vocabulary List (MSVL)"},
  ]);
  const rankOptions = Object.freeze([
    {value:"all", label:"All HK rank bands"}, {value:"off", label:"No HK rank colour"},
    ...rankBands.map(band => ({value:band.value,label:"HK ranks "+band.label})),
  ]);
  const classYears = Object.freeze([
    {value:"", label:"Choose a year"},
    ...["P", "S"].flatMap(stage => Array.from({length:6}, (_, index) => {
      const year = index + 1;
      const value = stage + year;
      return {value, label:stage === "P" ? `Primary ${year} (${value})` : `Secondary ${year} (${value} / Form ${year})`};
    })),
  ]);
  const classYearLabel = year => `First seen in ${year} or later`;
  const classYearAction = (year, active) => active ? "Clear class-year highlights"
    : year ? `Highlight words first seen in ${year} or later` : "Highlight by class year";
  const cpbLabel = "100 sight words (CPB100)";
  const listForCoverage = (list, selected) => ["90","95","98"].includes(list) ? list : selected;
  const listLabel = (list, target) => list === "outside" ? "Outside the "+target+"% core list"
    : listOptions.find(option => option.value === list)?.label;
  const markLabel = (settings, target) => settings.classYear ? classYearLabel(settings.classYear) : listLabel(settings.list,target);
  function firstSeenInOrAfter(record, year) {
    if (!record || !year) return false;
    const first = classYears.findIndex(option => option.value === record);
    const selected = classYears.findIndex(option => option.value === year);
    return selected > 0 && first >= selected;
  }
  const subjectRecorded = value => value != null && !/^(|0|false|no|null|none|—)$/i.test(String(value).trim());
  function marks(settings, facts) {
    const rank = settings.rank === "off" || !Number.isInteger(facts.rank) ? null
      : rankBands.find(band => (settings.rank === "all" || settings.rank === band.value)
        && facts.rank >= band.start && facts.rank <= band.end) || null;
    const list = settings.classYear ? firstSeenInOrAfter(facts.firstSeen, settings.classYear)
      : settings.list === "none" ? false : settings.list === "awl" ? facts.awl === 1 || facts.awl === true
      : settings.list === "msvl" ? subjectRecorded(facts.msvl)
        : settings.list === "outside" ? !facts.inList : Boolean(facts.inList);
    return {rank, list, cpb: settings.cpb && Boolean(facts.cpb)};
  }
  function comparison(included, total) {
    const outside = total - included;
    return {
      value: total ? included+" of "+total+" "+(total === 1 ? "word" : "words")+" · "+Number((100*included/total).toFixed(1))+"%" : "No words to count.",
      outsideLabel: "Highlight "+outside+" "+(outside === 1 ? "word" : "words")+" outside the list",
    };
  }
  const policy = Object.freeze({defaults, plain, rankBands, listOptions, rankOptions, classYears, classYearAction, cpbLabel, listForCoverage, listLabel, markLabel, marks, comparison});
  if (typeof module !== "undefined" && module.exports) module.exports = policy;
  else root.HKELE_READER_POLICY = policy;
})(globalThis);
