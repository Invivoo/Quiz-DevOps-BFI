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
  let sharedMode = false; // true quand on consulte un résultat reçu par lien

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
  const tallyHint = document.getElementById("tally-hint");
  const resultsTallyStrip = document.getElementById("results-tally-strip");
  const reviewListTitle = document.getElementById("review-list-title");

  const domainIntroEl = document.getElementById("domain-intro");
  const scenarioText = document.getElementById("scenario-text");
  const questionText = document.getElementById("question-text");
  const optionsEl = document.getElementById("options");
  const feedbackEl = document.getElementById("feedback");
  const feedbackVerdict = document.getElementById("feedback-verdict");
  const feedbackExplain = document.getElementById("feedback-explain");

  const sharedBanner = document.getElementById("shared-banner");
  const shareBlock = document.getElementById("share-block");
  const shareInput = document.getElementById("share-input");
  const btnShareCopy = document.getElementById("btn-share-copy");

  // ---- Modale de consultation ------------------------------------------
  const reviewOverlay = document.getElementById("review-overlay");
  const reviewClose = document.getElementById("review-close");
  const reviewDomainLetter = document.getElementById("review-domain-letter");
  const reviewDomainName = document.getElementById("review-domain-name");
  const reviewCaseId = document.getElementById("review-case-id");
  const reviewScenarioText = document.getElementById("review-scenario-text");
  const reviewQuestionText = document.getElementById("review-question-text");
  const reviewOptionsEl = document.getElementById("review-options");
  const reviewFeedbackExplain = document.getElementById("review-feedback-explain");

  function showScreen(el) {
    [screenIntro, screenQuiz, screenResults].forEach((s) => s.classList.remove("active"));
    el.classList.add("active");
    window.scrollTo(0, 0);
  }

  function renderTally() {
    tallyStrip.innerHTML = "";
    FLOW.forEach((item, i) => {
      const done = i < cursor && answers[i];
      const mark = document.createElement(done ? "button" : "span");
      mark.className = "tally-mark";
      if (done) {
        mark.type = "button";
        mark.classList.add("clickable", answers[i].correct ? "correct" : "wrong");
        mark.setAttribute(
          "aria-label",
          `Question ${i + 1} : ${answers[i].correct ? "bonne réponse" : "mauvaise réponse"}, revoir`
        );
        mark.addEventListener("click", () => openReview(i));
      } else if (i === cursor) {
        mark.classList.add("current");
      }
      tallyStrip.appendChild(mark);
    });
    tallyHint.hidden = answers.filter(Boolean).length === 0;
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
      chosenText: item.displayOptions[idx],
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
    feedbackVerdict.hidden = true;
    feedbackExplain.textContent = kase.explain;

    btnNext.disabled = false;
    renderTally();
  }

  // ---- Modale de consultation --------------------------------------------
  // Rouvre une question déjà traitée en lecture seule : la réponse donnée
  // à l'époque et la bonne réponse restent visibles, rien n'est cliquable.
  function openReview(flowIndex) {
    const item = FLOW[flowIndex];
    const ans = answers[flowIndex];
    if (!item || !ans) return;
    const { domain, kase } = item;

    reviewDomainLetter.textContent = domain.letter;
    reviewDomainName.textContent = domain.name;
    reviewCaseId.textContent = `Question ${String(flowIndex + 1).padStart(2, "0")} / ${String(FLOW.length).padStart(2, "0")}`;
    reviewScenarioText.textContent = kase.scenario;
    reviewQuestionText.textContent = kase.question;

    reviewOptionsEl.innerHTML = "";
    const letters = ["A", "B", "C", "D"];
    item.displayOptions.forEach((optText, idx) => {
      const div = document.createElement("div");
      div.className = "option";
      div.innerHTML = `<span class="option-tag">${letters[idx]}</span><span>${optText}</span>`;
      const isCorrectOpt = idx === item.displayCorrect;
      const isChosenOpt = optText === ans.chosenText;
      if (isCorrectOpt) div.classList.add("correct");
      if (isChosenOpt && !isCorrectOpt) div.classList.add("incorrect");
      if (!isCorrectOpt && !isChosenOpt) div.classList.add("dim");
      reviewOptionsEl.appendChild(div);
    });

    reviewFeedbackExplain.textContent = kase.explain;

    reviewOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    reviewClose.focus();
  }

  function closeReview() {
    reviewOverlay.hidden = true;
    document.body.style.overflow = "";
  }

  reviewClose.addEventListener("click", closeReview);
  reviewOverlay.addEventListener("click", (e) => {
    if (e.target === reviewOverlay) closeReview();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !reviewOverlay.hidden) closeReview();
  });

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
    sharedMode = false;
    clearShareParam();
    showScreen(screenIntro);
  });

  function finish(wasStopped) {
    stopped = wasStopped;
    sharedMode = false;
    showScreen(screenResults);
    renderResults();
  }

  function renderResults() {
    const given = answers.filter(Boolean);
    const totalWeight = given.reduce((s, a) => s + a.weight, 0);
    const scoredWeight = given.reduce((s, a) => s + (a.correct ? a.weight : 0), 0);
    const pct = totalWeight > 0 ? Math.round((scoredWeight / totalWeight) * 100) : 0;

    sharedBanner.hidden = !sharedMode;

    document.getElementById("results-eyebrow").textContent = sharedMode
      ? "Résultat partagé"
      : stopped
      ? "Arrêt anticipé"
      : "Quiz terminé";
    document.getElementById("results-title").textContent = stopped || sharedMode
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
      ${(stopped || sharedMode) && given.length < FLOW.length ? `<span>Le reste n'a pas été traité : ça ne compte ni pour, ni contre.</span>` : ""}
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

    renderResultsTally(given.length > 0);
    renderShare(given);

    btnRestart.textContent = sharedMode ? "Faire le quiz à mon tour" : "Reprendre à zéro";
  }

  // Rangée de cases sur l'écran résultats : seule façon de revoir une
  // question une fois le quiz terminé (ou en consultant un lien partagé).
  function renderResultsTally(hasAny) {
    resultsTallyStrip.innerHTML = "";
    reviewListTitle.hidden = !hasAny;
    resultsTallyStrip.hidden = !hasAny;
    FLOW.forEach((item, i) => {
      const ans = answers[i];
      const el = document.createElement(ans ? "button" : "span");
      el.className = "tally-mark";
      if (ans) {
        el.type = "button";
        el.classList.add("clickable", ans.correct ? "correct" : "wrong");
        el.title = `Question ${i + 1} — ${item.domain.name}`;
        el.setAttribute(
          "aria-label",
          `Question ${i + 1} : ${ans.correct ? "bonne réponse" : "mauvaise réponse"}, revoir`
        );
        el.addEventListener("click", () => openReview(i));
      } else {
        el.classList.add("notreached");
        el.title = `Question ${i + 1} — non traitée`;
      }
      resultsTallyStrip.appendChild(el);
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

  // ==========================================================================
  // PARTAGE PAR URL
  // Encode uniquement les questions traitées : pour chaque question du FLOW,
  // soit rien (non traitée), soit l'index de la bonne réponse dans l'ordre
  // d'affichage d'origine + l'index de l'option choisie dans ce même ordre.
  // Stocké en base64 (JSON compact) dans le fragment #s=..., pour rester
  // 100% côté client — aucune donnée n'est envoyée à un serveur.
  // ==========================================================================
  const SHARE_PARAM = "s";

  function encodeShare() {
    // c = tableau parallèle à FLOW ; null si non traitée, sinon
    // [displayCorrectIdx, chosenIdx dans l'ordre d'affichage d'origine].
    const c = FLOW.map((item, i) => {
      const ans = answers[i];
      if (!ans) return null;
      return [item.displayCorrect, item.displayOptions.indexOf(ans.chosenText)];
    });
    const payload = { v: 1, st: stopped ? 1 : 0, c };
    const json = JSON.stringify(payload);
    try {
      return btoa(unescape(encodeURIComponent(json)));
    } catch (e) {
      return "";
    }
  }

  function decodeShare(str) {
    try {
      const json = decodeURIComponent(escape(atob(str)));
      const payload = JSON.parse(json);
      if (!payload || payload.v !== 1 || !Array.isArray(payload.c)) return null;
      return payload;
    } catch (e) {
      return null;
    }
  }

  function renderShare(given) {
    if (sharedMode || given.length === 0) {
      shareBlock.hidden = true;
      return;
    }
    shareBlock.hidden = false;
    const encoded = encodeShare();
    const url = `${location.origin}${location.pathname}#${SHARE_PARAM}=${encoded}`;
    shareInput.value = url;
  }

  btnShareCopy.addEventListener("click", async () => {
    shareInput.select();
    shareInput.setSelectionRange(0, shareInput.value.length);
    let copied = false;
    try {
      await navigator.clipboard.writeText(shareInput.value);
      copied = true;
    } catch (e) {
      try {
        copied = document.execCommand("copy");
      } catch (e2) {
        copied = false;
      }
    }
    const original = "Copier le lien";
    btnShareCopy.textContent = copied ? "Lien copié" : "Copie impossible";
    btnShareCopy.classList.toggle("btn-copied", copied);
    setTimeout(() => {
      btnShareCopy.textContent = original;
      btnShareCopy.classList.remove("btn-copied");
    }, 2000);
  });

  function clearShareParam() {
    if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  // Applique un résultat décodé depuis l'URL : reconstitue `answers` en
  // recalculant le poids via caseWeight (jamais stocké dans le lien) et en
  // comparant les deux index encodés pour retrouver `correct`.
  function loadFromShare(payload) {
    answers = FLOW.map((item, i) => {
      const entry = payload.c[i];
      if (!entry) return undefined;
      const [correctIdx, chosenIdx] = entry;
      const { domain, kase } = item;
      const correct = chosenIdx === correctIdx;
      const chosenText =
        chosenIdx >= 0 && chosenIdx < item.displayOptions.length ? item.displayOptions[chosenIdx] : null;
      return {
        domainId: domain.id,
        domainName: domain.name,
        level: kase.level,
        weight: caseWeight(domain, kase),
        correct,
        chosenText,
      };
    });
    stopped = !!payload.st;
    sharedMode = true;
    showScreen(screenResults);
    renderResults();
  }

  function tryLoadShareFromUrl() {
    const hash = location.hash || "";
    const match = hash.match(new RegExp(`${SHARE_PARAM}=([^&]+)`));
    if (!match) return false;
    const payload = decodeShare(decodeURIComponent(match[1]));
    if (!payload) return false;
    loadFromShare(payload);
    return true;
  }

  if (!tryLoadShareFromUrl()) {
    showScreen(screenIntro);
  }
})();
