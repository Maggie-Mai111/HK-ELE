(() => {
  "use strict";
  const visual = globalThis.HKELE_VISUAL_GUIDE;
  const standalone = document.documentElement.hasAttribute("data-standalone-guide");
  const params = new URLSearchParams(location.search);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const dialog = document.createElement("dialog");
  dialog.className = "teacher-help-dialog";
  dialog.setAttribute("aria-labelledby", "teacher-help-title");
  document.body.appendChild(dialog);
  function guideUrl() { const url = new URL("guide.html", location.href); url.search = new URLSearchParams({guide:topic,step:String(steps[topic]+1)}).toString(); return url.href; }
  function finish() { if (standalone) { topic="browse"; steps.browse=0; render(); } else dialog.close(); }
  const steps = {browse: 0, check: 0};
  const topics = {browse: "Find words", check: "Check a Text"};
  const headerGuide = document.querySelector(".site-header [data-teacher-help=context]");
  let opener, overflow, topic;

  const marker = index => String.fromCharCode(65 + index);
  const formatCopy = text => esc(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  const paragraphs = text => text.split("\n").map(line => `<p>${formatCopy(line)}</p>`).join("");

  function illustration(step) {
    const image = step.image;
    const imageUrl = esc(image.file + "?v=167");
    const boxes = image.markers.map(({left, top, width, height, badge}, index) =>
      `<span class="help-marker" data-badge="${esc(badge)}" style="--left:${left}%;--top:${top}%;--width:${width}%;--height:${height}%" aria-hidden="true"><span>${marker(index)}</span></span>`).join("");
    const callouts = step.callouts.map(([label, body, bullets, closing], index) => {
      const list = bullets ? `<ul>${bullets.map(item => `<li>${formatCopy(item)}</li>`).join("")}</ul>` : "";
      const wide = step.wideCallouts?.includes(index) || (index === step.callouts.length - 1 && (step.callouts.length - (step.wideCallouts?.length || 0)) % 2 === 1);
      const classes = [wide ? "help-callout-wide" : "", step.compactCallouts?.includes(index) ? "help-callout-compact" : ""].filter(Boolean).join(" ");
      return `<li${classes ? ` class="${classes}"` : ""}><span class="help-callout-letter" aria-hidden="true">${marker(index)}</span><div><strong class="help-callout-title">${esc(label)}</strong>${step.sectionedCallouts?.includes(index) ? `<div class="help-callout-sections">${paragraphs(body)}</div>` : paragraphs(body)}${list}${closing ? paragraphs(closing) : ""}</div></li>`;
    }).join("");
    return `<div class="help-visual-grid${step.layout === "below" ? " help-visual-below" : step.layout === "portrait" ? " help-visual-portrait" : ""}">
      <figure data-guide-image="${esc(image.file)}">
        <div class="help-visual-frame"><div class="help-visual-image"><img src="${imageUrl}" width="${image.width}" height="${image.height}" alt="${esc(step.alt)}">${boxes}</div></div>
        <figcaption><a href="${imageUrl}" target="_blank" rel="noopener">Open screenshot in a new tab</a></figcaption>
      </figure>
      <div class="help-visual-explanations">
        <ol class="help-visual-callouts${step.calloutLayout === "search-results" ? " help-search-results" : step.calloutLayout === "read-columns" ? " help-read-columns" : ""}">${callouts}</ol>
        ${step.tools ? `<p class="help-visual-tools">${formatCopy(step.tools)}</p>` : ""}
        ${step.decision ? `<p class="help-visual-decision">${formatCopy(step.decision)}</p>` : ""}
        ${step.more ? `<details class="help-guide-reference"><summary>${esc(step.more.title)}</summary><div>${paragraphs(step.more.body)}</div></details>` : ""}
      </div>
    </div>`;
  }

  function visualGuide() {
    const guide = visual[topic];
    const currentStep = steps[topic];
    const step = guide.steps[currentStep];
    const finalStep = currentStep === guide.steps.length - 1;
    const previous = currentStep
      ? `<button type="button" data-visual-step="${currentStep - 1}">Previous step</button>` : "";
    const next = !finalStep
      ? `<button type="button" class="primary" data-visual-step="${currentStep + 1}">Next step</button>`
      : topic === "browse"
        ? '<button type="button" class="primary" data-tour-next>Continue to Check a Text</button>'
        : `<button type="button" class="primary" data-tour-finish>${standalone ? 'Start again' : 'Finish guide'}</button>`;
    return `<nav class="help-visual-topics" aria-label="Guide topics">${Object.entries(topics).map(([key, label]) =>
      `<button type="button" data-guide-topic="${key}"${key === topic ? ' aria-current="true"' : ""}>${label}</button>`).join("")}</nav>
    <div class="help-visual-intro">
      <p class="help-tour-progress" role="status">Part ${topic === "browse" ? 1 : 2} of 2</p>

    </div>
    <p class="hint">Choose any step below, or use <strong>Next step</strong> to follow the guide.</p>
    <nav aria-label="Guide steps" class="help-visual-steps" style="--guide-steps:${guide.steps.length}">${guide.steps.map((item, index) =>
      `<button type="button" data-visual-step="${index}"${index === currentStep ? ' aria-current="step"' : ''}><span>${index + 1}</span>${esc(item.label)}</button>`).join("")}</nav>
    <section class="help-visual-stage" aria-labelledby="help-visual-step-title">
      <h3 id="help-visual-step-title" tabindex="-1">${esc(step.title)}</h3>
      ${step.intro ? `<p class="help-step-intro">${formatCopy(step.intro)}</p>` : ""}
      ${illustration(step)}
      ${step.supplement ? `<h4>${esc(step.supplement.title)}</h4>${illustration(step.supplement)}` : ""}
      ${step.example ? `<details class="help-visual-example">
        <summary>${esc(step.example.toggle)}</summary>
        <h4>${esc(step.example.title)}</h4>
        ${illustration(step.example)}
      </details>` : ""}
      <div class="help-visual-paging">${previous}<button type="button" data-guide-contents>All steps ↑</button>${next}</div>
      ${standalone ? "" : `<div class="help-practice-exit"><button type="button" data-start-onboarding="${topic === "browse" ? "lookup" : "text"}">Close guide and try this task</button></div>`}
    </section>`;
  }

  function render() {
    dialog.dataset.guideTopic = topic;
    dialog.querySelector(".teacher-help-body").innerHTML = visualGuide();
    dialog.scrollTop = 0;
    const link = dialog.querySelector("[data-guide-window]"); if(link) link.href=guideUrl();
    if(standalone) { history.replaceState(null,"",guideUrl()); window.scrollTo(0,0); }
  }

  function open(mode, trigger) {
    const html = document.documentElement;
    if (html.hasAttribute("data-consent-pending") || html.hasAttribute("data-privacy-open") || dialog.open) return;
    opener = trigger;
    overflow = document.body.style.overflow;
    const currentView = document.querySelector(".site-header .nav-button[aria-current=page]")?.dataset.view;
    topic = mode === "context" && currentView === "check" ? "check" : "browse";
    if (mode === "welcome") steps.browse = steps.check = 0;
    if (mode === "columns") steps.browse = visual.browse.steps.findIndex(step => step.image.file.endsWith("/find-columns.png"));
    if(standalone) { topic=params.get("guide")==="check"?"check":"browse"; const step=Number(params.get("step")); steps[topic]=Number.isInteger(step)&&step>=1&&step<=visual[topic].steps.length?step-1:0; }
    dialog.innerHTML = `<div class="teacher-help-inner"><header><h1 id="teacher-help-title">Quick guide</h1>${standalone ? "" : '<a data-guide-window target="_blank" rel="noopener noreferrer">Open guide in a new window ↗</a>'}<button type="button" data-help-close>${standalone ? "First step" : "Close"}</button></header><div class="teacher-help-body"></div></div>`;
    dialog.querySelector("[data-help-close]").addEventListener("click", finish);
    render();
    document.body.style.overflow = "hidden";
    if(standalone) dialog.show(); else dialog.showModal();
    if (mode === "welcome") document.dispatchEvent(new Event("hkele:welcome-guide-opened"));
    dialog.querySelector("[data-help-close]").focus({preventScroll:true});
  }
  dialog.addEventListener("close", () => {
    document.body.style.overflow = overflow ?? "";
    opener?.focus({preventScroll:true});
  });
  dialog.addEventListener("click", event => {
    if(event.target === dialog) return;
    if (event.target.closest("button[data-tour-finish]")) {
      finish();
      return;
    }
    if (event.target.closest("button[data-guide-contents]")) {
      dialog.scrollTop = 0;
      if (standalone) window.scrollTo(0, 0);
      dialog.querySelector('.help-visual-steps button[aria-current="step"]').focus({preventScroll:true});
      return;
    }
    const choice = event.target.closest("button[data-guide-topic]");
    if (event.target.closest("button[data-tour-next]")) {
      topic = "check";
      steps.check = 0;
    } else if (choice) {
      topic = choice.dataset.guideTopic;
    } else {
      const button = event.target.closest("[data-visual-step]");
      if (!button || !topic) return;
      const next = Number(button.dataset.visualStep);
      if (!Number.isInteger(next) || !visual[topic].steps[next]) return;
      steps[topic] = next;
    }
    render();
    dialog.querySelector("#help-visual-step-title").focus({preventScroll:true});
  });
  if(standalone) open("standalone", null);
  document.addEventListener("hkele:open-welcome-guide", () => open("welcome", headerGuide));
  document.addEventListener("click", event => { const button = event.target.closest("[data-teacher-help]"); if (button) open(button.dataset.teacherHelp, button); });
})();


