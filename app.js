(function () {
  "use strict";

  const FLOW = [];
  DOMAINS.forEach((domain, di) => {
    const sortedCases = [...domain.cases].sort((a, b) => a.level - b.level);
    sortedCases.forEach((kase, ci) => {
      FLOW.push({
        domain,
        domainIndex: di,
        kase,
        caseIndexInDomain: ci,
        casesInDomain: sortedCases.length,
      });
    });
  });

  // Mélange déterministe des options de chaque question, calculé une seule
  // fois au chargement. shuffledOptions[i] est la liste des options dans
  // leur ordre d'affichage ; shuffledCorrect[i] est l'index (dans cet ordre)
  // de la bonne réponse. Ça évite que la bonne réponse soit toujours en A.
  function shuffle(array) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  FLOW.forEach((item) => {
    const { kase } = item;
    const order = shuffle(kase.options.map((_, i) => i));
    item.displayOptions = order.map((originalIdx) => kase.options[originalIdx]);
    item.displayCorrect = order.indexOf(kase.correct);
  });

  let cursor = 0;
  let stopped = false;
  let answers = [];
  let awaitingNext = false;

  const screenIntro = document.getElementById("screen-intro");
  const screenQuiz = document.getElementById("screen-quiz");
  const screenResults = document.getElementById("screen-results");

  const btnStart = document.getElementById("btn-start");
  const btnStop = document.getElementById("btn-stop");
  const btnNext = document.getElementById("btn-next");
  const btnRestart = document.getElementById("btn-restart");

  const domainLetterEl = document.getElementById("domain-letter");
  const domainNameEl = document.getElementById("domain-name");
  const caseIdEl = document.getElementById("case-id");
  const tallyStrip = document.getElementById("tally-strip");

  const domainIntroEl = document.getElementById("domain-intro");
  const scenarioText = document.getElementById("scenario-text");
  const questionText = document.getElementById("question-text");
  const optionsEl = document.getElementById("options");
  const feedbackEl = document.getElementById("feedback");
  const feedbackVerdict = document.getElementById("feedback-verdict");
  const feedbackExplain = document.getElementById("feedback-explain");

  function showScreen(el) {
    [screenIntro, screenQuiz, screenResults].forEach((s) => s.classList.remove("active"));
    el.classList.add("active");
    window.scrollTo(0, 0);
  }

  function renderTally() {
    tallyStrip.innerHTML = "";
    FLOW.forEach((item, i) => {
      const mark = document.createElement("span");
      mark.className = "tally-mark";
      if (i < cursor) {
        mark.classList.add("done");
        const ans = answers[i];
        if (ans && !ans.correct) mark.classList.add("wrong");
      } else if (i === cursor) {
        mark.classList.add("current");
      }
      tallyStrip.appendChild(mark);
    });
  }

  function renderCase() {
    const item = FLOW[cursor];
    const { domain, kase } = item;

    domainLetterEl.textContent = domain.letter;
    domainNameEl.textContent = domain.name;
    caseIdEl.textContent = `Question ${String(cursor + 1).padStart(2, "0")} / ${String(FLOW.length).padStart(2, "0")}`;

    domainIntroEl.textContent = domain.intro;
    scenarioText.textContent = kase.scenario;
    questionText.textContent = kase.question;

    optionsEl.innerHTML = "";
    const letters = ["A", "B", "C", "D"];
    item.displayOptions.forEach((optText, idx) => {
      const btn = document.createElement("button");
      btn.className = "option";
      btn.type = "button";
      btn.innerHTML = `<span class="option-tag">${letters[idx]}</span><span>${optText}</span>`;
      btn.addEventListener("click", () => selectOption(idx));
      optionsEl.appendChild(btn);
    });

    feedbackEl.hidden = true;
    btnNext.disabled = true;
    btnNext.textContent = isLastCase() ? "Voir le score" : "Question suivante";
    awaitingNext = false;

    renderTally();
  }

  function isLastCase() {
    return cursor === FLOW.length - 1;
  }

  function selectOption(idx) {
    if (awaitingNext) return;
    awaitingNext = true;

    const item = FLOW[cursor];
    const { domain, kase } = item;
    const correct = idx === item.displayCorrect;
    const weight = caseWeight(domain, kase);

    answers[cursor] = {
      domainId: domain.id,
      domainName: domain.name,
      level: kase.level,
      weight,
      correct,
    };

    const optionEls = Array.from(optionsEl.children);
    optionEls.forEach((el, i) => {
      el.disabled = true;
      if (i === item.displayCorrect) el.classList.add("correct");
      if (i === idx && idx !== item.displayCorrect) el.classList.add("incorrect");
      if (i === idx) el.classList.add("selected");
      if (i !== idx && i !== item.displayCorrect) el.classList.add("dim");
    });

    feedbackEl.hidden = false;
    feedbackVerdict.textContent = correct ? "✔" : "X";
    feedbackVerdict.className = "feedback-verdict " + (correct ? "ok" : "ko");
    feedbackExplain.textContent = kase.explain;

    btnNext.disabled = false;
    renderTally();
  }

  btnStart.addEventListener("click", () => {
    cursor = 0;
    stopped = false;
    answers = [];
    showScreen(screenQuiz);
    renderCase();
  });

  btnNext.addEventListener("click", () => {
    if (!awaitingNext) return;
    if (isLastCase()) {
      finish(false);
      return;
    }
    cursor += 1;
    renderCase();
  });

  btnStop.addEventListener("click", () => {
    if (answers.filter(Boolean).length === 0) {
      const ok = window.confirm("Aucune question traitée pour l'instant : le score sera vide. Continuer ?");
      if (!ok) return;
    }
    finish(true);
  });

  btnRestart.addEventListener("click", () => {
    cursor = 0;
    stopped = false;
    answers = [];
    showScreen(screenIntro);
  });

  function finish(wasStopped) {
    stopped = wasStopped;
    showScreen(screenResults);
    renderResults();
  }

  function renderResults() {
    const given = answers.filter(Boolean);
    const totalWeight = given.reduce((s, a) => s + a.weight, 0);
    const scoredWeight = given.reduce((s, a) => s + (a.correct ? a.weight : 0), 0);
    const pct = totalWeight > 0 ? Math.round((scoredWeight / totalWeight) * 100) : 0;

    document.getElementById("results-eyebrow").textContent = stopped
      ? "Arrêt anticipé"
      : "Quiz terminé";
    document.getElementById("results-title").textContent = stopped
      ? "Score sur les questions traitées"
      : "Bilan";

    document.getElementById("score-big").textContent = pct + "%";

    const verdictEl = document.getElementById("score-verdict");
    verdictEl.textContent = verdictText(pct, given.length, FLOW.length);

    const factsEl = document.getElementById("score-facts");
    const nCorrect = given.filter((a) => a.correct).length;
    const domainsTouched = new Set(given.map((a) => a.domainId)).size;
    factsEl.innerHTML = `
      <span>Questions traitées : <b>${given.length} / ${FLOW.length}</b></span>
      <span>Bonnes réponses : <b>${nCorrect} / ${given.length || 0}</b></span>
      <span>Domaines abordés : <b>${domainsTouched} / ${DOMAINS.length}</b></span>
      ${stopped && given.length < FLOW.length ? `<span>Le reste n'a pas été traité : ça ne compte ni pour, ni contre.</span>` : ""}
    `;

    const breakdownEl = document.getElementById("breakdown");
    breakdownEl.innerHTML = "";
    DOMAINS.forEach((domain) => {
      const domainAnswers = given.filter((a) => a.domainId === domain.id);
      const row = document.createElement("div");
      row.className = "bd-row";

      if (domainAnswers.length === 0) {
        row.innerHTML = `
          <span class="bd-letter">${domain.letter}</span>
          <div class="bd-mid">
            <div class="bd-name">${domain.name}</div>
            <div class="bd-bar"><div class="bd-bar-fill" style="width:0%;background:var(--rule-strong)"></div></div>
          </div>
          <span class="bd-notreached">non traité</span>
        `;
        breakdownEl.appendChild(row);
        return;
      }

      const dW = domainAnswers.reduce((s, a) => s + a.weight, 0);
      const dS = domainAnswers.reduce((s, a) => s + (a.correct ? a.weight : 0), 0);
      const dPct = Math.round((dS / dW) * 100);
      let color = "var(--stamp-red)";
      if (dPct >= 75) color = "var(--stamp-green)";
      else if (dPct >= 50) color = "var(--brass)";

      row.innerHTML = `
        <span class="bd-letter">${domain.letter}</span>
        <div class="bd-mid">
          <div class="bd-name">${domain.name}</div>
          <div class="bd-bar"><div class="bd-bar-fill" style="width:${dPct}%;background:${color}"></div></div>
        </div>
        <span class="bd-pct" style="color:${color}">${dPct}%</span>
      `;
      breakdownEl.appendChild(row);
    });
  }

  function verdictText(pct, nGiven, nTotal) {
    if (nGiven === 0) return "Rien à évaluer pour l'instant. Relancez quand vous êtes prêt.";
    const partial = nGiven < nTotal;
    if (pct >= 85) {
      return partial
        ? "Du solide sur ce que vous avez traité, largement au-dessus de ce qu'on attend en banque."
        : "Un niveau qui tient face aux exigences d'une banque, sur l'ensemble des domaines.";
    }
    if (pct >= 65) {
      return partial
        ? "Correct dans l'ensemble, avec des trous à combler ici ou là."
        : "Un socle correct, mais quelques domaines méritent d'être creusés : voir le détail plus bas.";
    }
    if (pct >= 40) return "Les bases sont là, les écarts aussi. Le détail par domaine ci-dessous montre où ça coince.";
    return "L'écart est net entre ce qui est attendu et les réponses données. De quoi bâtir un plan de travail, au moins.";
  }

  showScreen(screenIntro);
})();
