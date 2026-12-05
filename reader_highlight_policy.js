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
    {value:"none", label:"Choose a list"}, {value:"90", label:"HK-ELE 90% list"},
    {value:"95", label:"HK-ELE 95% list"}, {value:"98", label:"HK-ELE 98% list"},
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
  const classYearAction = (year, active) => active ? "Clear class-year highlights"
    : year ? `Highlight words first seen in ${year} or later` : "Highlight by class year";
  const cpbLabel = "100 Children’s Picture Book sight words (CPB100)";
  const listForCoverage = (list, selected) => ["90","95","98"].includes(list) ? list : selected;
  const listLabel = (list, target) => list === "outside" ? "Outside the HK-ELE "+target+"% list"
    : listOptions.find(option => option.value === list)?.label;
  const markLabel = (settings, target) => settings.usGrade !== undefined ? `US grade reference: ${Number(settings.usGrade) === 0 ? "Kindergarten" : "Grade " + settings.usGrade} ${settings.yearMatch === "later" ? "or later" : "only"}`
    : settings.classYear ? `First seen in HK English textbooks: ${settings.classYear} ${settings.yearMatch === "only" ? "only" : "or later"}` : listLabel(settings.list,target);
  function includesUsGrade(record, selected, matchMode = "only") {
    if (record == null || selected === "" || selected == null) return false;
    const grade = Number(selected);
    if (!Number.isInteger(grade) || grade < 0 || grade > 12) return false;
    const label = String(record).trim().replace(/[–—]/g,"-");
    if (/^Kindergarten$/i.test(label)) return grade === 0;
    if (/^Kindergarten\s*-\s*Grade 1$/i.test(label)) return grade <= 1;
    if (/^Grade 12\s*-\s*College$/i.test(label)) return matchMode === "later" || grade === 12;
    const match = /^Grades?\s+(\d{1,2})(?:\s*-\s*(\d{1,2}))?$/i.exec(label);
    if (!match) return false;
    const start = Number(match[1]), end = Number(match[2] || match[1]);
    return start >= 1 && end <= 12 && start <= end && (matchMode === "later" ? grade <= end : grade >= start && grade <= end);
  }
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
    const list = settings.usGrade !== undefined ? includesUsGrade(facts.usGrade, settings.usGrade, settings.yearMatch)
      : settings.classYear ? (settings.yearMatch === "only" ? classYears.some(x=>x.value && x.value === settings.classYear) && facts.firstSeen === settings.classYear : firstSeenInOrAfter(facts.firstSeen, settings.classYear))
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
  // Website layers share the established matching rules, but allow list and year marks together.
  const layerDefaults = Object.freeze({rank:"all",list:"cpb",yearSource:"none",hkYear:"",yearMatch:"only",usGrade:""});
  const layerPlain = Object.freeze({...layerDefaults,rank:"off",list:"none"});
  const layerListOptions = Object.freeze([{value:"none",label:"No word-list marks"},{value:"cpb",label:"CPB100 sight words"},...listOptions.filter(x=>x.value!=="none")]);
  const layerYearSettings = s => s.yearSource === "hk" ? {classYear:s.hkYear,yearMatch:s.yearMatch} : s.yearSource === "us" ? {usGrade:s.usGrade,yearMatch:s.yearMatch} : {};
  const layerYearLabel = s => s.yearSource === "none" ? "No year marks" : markLabel({...layerYearSettings(s),list:"none"});
  const layerListLabel = s => s.list === "cpb" ? cpbLabel : s.list === "none" ? "No word-list marks" : listLabel(s.list,s.outsideTarget);
  function layerMarks(settings,facts) {
    const listMarks = marks({rank:settings.rank,list:settings.list === "cpb" ? "none" : settings.list,cpb:false},facts);
    const year = settings.yearSource !== "none" && marks({rank:"off",list:"none",cpb:false,...layerYearSettings(settings)},facts).list;
    return {rank:listMarks.rank,list:settings.list === "cpb" ? Boolean(facts.cpb) : listMarks.list,year};
  }
  const multiLists = Object.freeze([
    {value:"cpb",label:cpbLabel,short:"CPB100",colour:"#6d3294"},
    {value:"90",label:"HK-ELE 90% list",short:"HK-ELE 90%",colour:"#176b42"},
    {value:"95",label:"HK-ELE 95% list",short:"HK-ELE 95%",colour:"#146a9c"},
    {value:"98",label:"HK-ELE 98% list",short:"HK-ELE 98%",colour:"#993b62"},
    {value:"awl",label:"Academic Word List (AWL)",short:"AWL",colour:"#a24c00"},
    {value:"msvl",label:"Middle School Vocabulary List (MSVL)",short:"MSVL",colour:"#006d70"},
    ...["90","95","98"].map(value=>({value:"outside:"+value,label:"Outside HK-ELE "+value+"% list",short:"Outside HK-ELE "+value+"%",colour:"#343434"})),
  ]);
  const multiDefaults=Object.freeze({ranks:rankBands.map(x=>x.value),lists:["cpb"],grades:[]});
  const multiPlain=Object.freeze({ranks:[],lists:[],grades:[]});
  const gradeLabel=n=>Number(n)===0?"Kindergarten":"Grade "+n;
  function multiMarks(settings,facts) {
    const rank=rankBands.find(b=>settings.ranks.includes(b.value)&&Number.isInteger(facts.rank)&&facts.rank>=b.start&&facts.rank<=b.end)||null;
    const lists=multiLists.filter(x=>settings.lists.includes(x.value)&&(
      x.value==="cpb"?Boolean(facts.cpb):x.value==="awl"?facts.awl===true||facts.awl===1:
      x.value==="msvl"?subjectRecorded(facts.msvl):x.value.startsWith("outside:")?!facts.membership?.[x.value.split(":")[1]]:Boolean(facts.membership?.[x.value])));
    const year=settings.grades.some(g=>includesUsGrade(facts.usGrade,g));
    return {rank,lists,year};
  }
  function underlineStyle(lists) {
    if(!lists.length)return "";
    return "linear-gradient(to right,"+lists.map((x,i)=>x.colour+" "+(100*i/lists.length)+"% "+(100*(i+1)/lists.length)+"%").join(",")+")";
  }
  const policy = Object.freeze({multiLists,multiDefaults,multiPlain,multiMarks,underlineStyle,gradeLabel,layerDefaults, layerPlain, layerListOptions, layerMarks, layerYearLabel, layerListLabel, defaults, plain, rankBands, listOptions, rankOptions, classYears, classYearAction, cpbLabel, listForCoverage, listLabel, markLabel, marks, comparison, includesUsGrade});
  if (typeof module !== "undefined" && module.exports) module.exports = policy;
  else root.HKELE_READER_POLICY = policy;
})(globalThis);
