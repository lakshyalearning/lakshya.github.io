// MCQ tests and question papers on the student page.
import { db, store, friendlyError, fillTable, fileLink, paperLink } from "./auth.js";
import { SUBJECTS, LETTERS, score } from "./tests.js";
import { addFilters } from "./filters.js";
import { PASS, passed, percentOf, makePart } from "./progress.js";

const $ = (id) => document.getElementById(id);

export function button(text, onClick, className = "row-button") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = className;
  el.textContent = text;
  el.addEventListener("click", onClick);
  return el;
}

const make = (tag, text, className) => {
  const el = document.createElement(tag);
  el.textContent = text || "";
  if (className) el.className = className;
  return el;
};

// `report` sends each piece of progress to the "My progress" card.
let filtersAdded = false;

export async function loadStudentTests(uid, grade, report) {
  // Subject filter and search above the test and question paper lists (added once).
  if (!filtersAdded) {
    filtersAdded = true;
    addFilters($("quiz-rows"), { subject: 0, search: true });
    addFilters($("paper-rows"), { subject: 0, search: true });
  }
  const access = await store.getDoc(store.doc(db, "access", uid));
  const allowed = access.exists() ? access.data().subjects : [];
  const subjects = SUBJECTS.filter((s) => allowed.includes(s));
  $("subjects").replaceChildren(...subjects.map((s) => make("li", s)));
  $("no-subjects").hidden = subjects.length > 0;
  report({ subjects });

  // One request per subject, asking only for what the rules allow this student to see.
  const visible = async (name) => (await Promise.all(subjects.map((subject) => store.getDocs(store.query(
    store.collection(db, name), store.where("grade", "==", grade),
    store.where("subject", "==", subject), store.where("visible", "==", true))))))
    .flatMap((result) => result.docs.map((d) => ({ id: d.id, ...d.data() })));

  const bySubject = (a, b) => SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject) || a.title.localeCompare(b.title);

  const mine = (name) => store.getDocs(store.query(store.collection(db, name), store.where("uid", "==", uid)));
  const reportProblem = (kind) => (err) => {
    report({ [kind]: { problem: friendlyError(err.code) } });
    throw err;
  };

  // ---------- question papers (worksheets) ----------
  let papers = [];
  let worksheets = null; // paper id -> marks, or null when they could not be loaded

  function drawPapers() {
    fillTable($("paper-rows"), papers.map((p) => {
      let file = p.hasFile ? null : paperLink(p.url);
      if (p.hasFile) {
        file = button("Get file", async () => {
          file.disabled = true;
          try {
            const saved = await store.getDoc(store.doc(db, "paperFiles", p.id));
            file.replaceWith(fileLink(saved.data()));
          } catch (err) {
            file.textContent = friendlyError(err.code);
          }
        });
      }
      const result = worksheets?.get(p.id);
      let status = "—";
      if (result) status = make("span", `✔ ${result.marks} / ${result.total}`, "done");
      else if (worksheets) status = button("Add my marks", () => askMarks(p));
      return [p.subject, p.title, file, status];
    }), "No question papers yet.");
  }

  function reportSheets() {
    report({ sheets: makePart(papers, worksheets.keys()) });
    document.dispatchEvent(new CustomEvent("student-stats", { detail: { sheets: worksheets.size } }));
  }

  function askMarks(paper) {
    $("marks-form").reset();
    $("marks-form").hidden = false;
    $("marks-name").textContent = `${paper.subject}: ${paper.title}`;
    $("marks-status").textContent = "";
    $("marks-got").focus();
    $("marks-form").onsubmit = async (event) => {
      event.preventDefault();
      const marks = Number($("marks-got").value);
      const total = Number($("marks-total").value);
      const say = (text) => { $("marks-status").textContent = text; };
      if (marks > total) return say("The marks you got cannot be more than the total marks.");
      if (!passed(marks, total)) {
        const needed = Math.ceil(total * PASS / 50) / 2;
        return say(`You scored ${percentOf(marks, total)}%. You need ${PASS}% (at least ${needed} out of ${total}) to complete it.`);
      }
      $("marks-save").disabled = true;
      try {
        await store.setDoc(store.doc(db, "worksheetDone", `${uid}_${paper.id}`),
          { uid, paperId: paper.id, marks, total, createdAt: store.serverTimestamp() });
        worksheets.set(paper.id, { marks, total });
        $("marks-form").hidden = true;
        say(`Well done! "${paper.title}" is completed.`);
        drawPapers();
        reportSheets();
      } catch (err) {
        say(friendlyError(err.code));
      } finally {
        $("marks-save").disabled = false;
      }
    };
  }

  $("marks-cancel").onclick = () => {
    $("marks-form").hidden = true;
    $("marks-status").textContent = "";
  };

  async function loadPapers() {
    papers = (await visible("papers").catch(reportProblem("sheets"))).sort(bySubject);
    $("papers-tab").hidden = !papers.length;
    drawPapers();
    const done = await mine("worksheetDone").catch(reportProblem("sheets"));
    worksheets = new Map(done.docs.map((d) => [d.data().paperId, d.data()]));
    drawPapers();
    reportSheets();
  }

  // ---------- MCQ tests ----------
  let quizzes = [];
  let attempts = new Map();
  const percents = new Map(); // quiz id -> score in percent

  const reportQuizzes = () => {
    report({ mcq: makePart(quizzes, quizzes.filter((q) => percents.get(q.id) >= PASS).map((q) => q.id)) });
    const all = [...percents.values()];
    document.dispatchEvent(new CustomEvent("student-stats", { detail: {
      attempts: all.length, passed: all.filter((x) => x >= PASS).length, best: Math.max(0, ...all) } }));
  };

  const titleOf = (quiz) => (quiz.chapter ? `${quiz.chapter}: ${quiz.title}` : quiz.title);
  const facts = (quiz) => [`${quiz.questions.length} questions`, quiz.maxMarks && `${quiz.maxMarks} marks`,
    quiz.minutes && `${quiz.minutes} min`].filter(Boolean).join(" · ");
  const round = (n) => Math.round(n * 100) / 100;

  // ---- the test clock ----
  // The start time (and answers so far) are kept on this device, so a refresh does not restart the clock.
  const saveKey = (quiz) => `lakshyaTest:${uid}:${quiz.id}`;
  const readSaved = (quiz) => { try { return JSON.parse(localStorage.getItem(saveKey(quiz))); } catch { return null; } };
  const writeSaved = (quiz, value) => {
    try { value ? localStorage.setItem(saveKey(quiz), JSON.stringify(value)) : localStorage.removeItem(saveKey(quiz)); } catch {}
  };
  let stopClock = () => {};
  const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  // The answers can be read only for tests this student has submitted.
  const readKey = async (quizId) => (await store.getDoc(store.doc(db, "keys", quizId))).data().answers;

  async function loadQuizzes() {
    quizzes = (await visible("quizzes")).sort(bySubject);
    const saved = await mine("attempts");
    attempts = new Map(saved.docs.map((d) => [d.data().quizId, d.data()]));
    percents.clear();
    await Promise.all(quizzes.filter((q) => attempts.has(q.id)).map(async (q) => {
      // One test with a problem must not hide the other tests.
      const key = await readKey(q.id).catch(() => null);
      if (key) percents.set(q.id, percentOf(score(attempts.get(q.id).answers, key), key.length));
    }));
    reportQuizzes();
    $("mcq-tab").hidden = !quizzes.length;
    $("quiz-view").replaceChildren();
    $("quiz-list").hidden = false;
    fillTable($("quiz-rows"), quizzes.map((quiz) => {
      const attempt = attempts.get(quiz.id);
      if (!attempt) return [quiz.subject, titleOf(quiz), facts(quiz), button("Start test", () => startTest(quiz))];
      const percent = percents.get(quiz.id);
      const action = make("span");
      action.append(button("View result", () => showResult(quiz, attempt.answers)));
      if (percent !== undefined) action.append(percent >= PASS ? make("span", `✔ Completed ${percent}%`, "done") : make("span", `${percent}% (need ${PASS}%)`, "not-done"));
      return [quiz.subject, titleOf(quiz), facts(quiz), action];
    }), "No tests yet.");
  }

  function open(title) {
    stopClock();
    $("quiz-list").hidden = true;
    const back = button("← Back to tests", () => loadQuizzes().catch((err) => ($("quiz-status").textContent = friendlyError(err.code))));
    $("quiz-status").textContent = "";
    $("quiz-view").replaceChildren(back, make("h3", title));
  }

  // Asks before starting a timed test, because the clock cannot be stopped.
  function startTest(quiz) {
    const resumed = quiz.minutes && readSaved(quiz);
    if (quiz.minutes && !resumed && !confirm(`This test has a time limit of ${quiz.minutes} minutes. The clock starts now and cannot be stopped. Start the test?`)) return;
    showTest(quiz);
  }

  function showTest(quiz) {
    open(`${quiz.subject}: ${titleOf(quiz)}`);
    const timed = Number(quiz.minutes) > 0;
    let saved = timed ? readSaved(quiz) : null;
    if (timed && !saved) {
      saved = { start: Date.now(), answers: {} };
      writeSaved(quiz, saved);
    }
    const info = [`${quiz.questions.length} questions`, quiz.maxMarks && `Maximum marks: ${quiz.maxMarks}`,
      timed && `Time: ${quiz.minutes} minutes`].filter(Boolean).join("   ·   ");
    $("quiz-view").append(make("p", info, "notice"));
    const timer = make("p", "", "test-clock");
    if (timed) $("quiz-view").append(timer);

    const form = document.createElement("form");
    const bar = make("div", "", "answer-bar");
    const barText = make("small", "");
    const barTrack = make("div", "", "track");
    const barFill = make("div", "", "fill");
    barTrack.append(barFill);
    bar.append(barText, barTrack);
    form.append(bar);
    const answered = () => quiz.questions.filter((_, i) => new FormData(form).get(`q${i}`) !== null).length;
    const updateBar = () => {
      const n = answered();
      barText.textContent = `Answered ${n} of ${quiz.questions.length}${n === quiz.questions.length ? " 🎯 All done. Check and submit!" : ""}`;
      barFill.style.width = `${n * 100 / quiz.questions.length}%`;
    };
    form.addEventListener("change", updateBar);
    quiz.questions.forEach((question, i) => {
      const set = make("fieldset", "", "question");
      set.append(make("legend", `${i + 1}. ${question.q}`));
      question.options.forEach((option, j) => {
        const label = make("label", "", "option");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = `q${i}`;
        radio.value = j;
        radio.required = true;
        radio.checked = saved?.answers?.[i] === j;
        radio.addEventListener("change", () => {
          if (!timed) return;
          saved.answers[i] = j;
          writeSaved(quiz, saved);
        });
        label.append(radio, make("span", `${LETTERS[j]}) ${option}`));
        set.append(label);
      });
      form.append(set);
    });
    const submit = make("button", "Submit answers", "btn dark");
    form.append(make("p", timed ? "You can submit this test only once. It is also submitted automatically when the time is over." : "You can submit this test only once."), submit);

    let sending = false;
    async function send(auto) {
      if (sending) return;
      sending = true;
      stopClock();
      submit.disabled = true;
      // A question left empty counts as -1 (wrong).
      const data = new FormData(form);
      const answers = quiz.questions.map((_, i) => (data.get(`q${i}`) === null ? -1 : Number(data.get(`q${i}`))));
      try {
        await store.setDoc(store.doc(db, "attempts", `${uid}_${quiz.id}`),
          { uid, quizId: quiz.id, answers, createdAt: store.serverTimestamp() });
        writeSaved(quiz, null);
        await showResult(quiz, answers, auto);
      } catch (err) {
        sending = false;
        submit.disabled = false;
        $("quiz-status").textContent = friendlyError(err.code);
        if (timed) startClock();
      }
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const empty = quiz.questions.length - answered();
      if (!confirm(`${empty ? `You have not answered ${empty} question${empty > 1 ? "s" : ""}. ` : ""}Submit your answers? You cannot change them afterwards.`)) return;
      send(false);
    });

    function startClock() {
      const tick = () => {
        const left = Math.max(0, Math.ceil((saved.start + quiz.minutes * 60000 - Date.now()) / 1000));
        timer.textContent = `⏱ Time left: ${clock(left)}`;
        timer.classList.toggle("low", left <= 60);
        if (left === 0) send(true);
      };
      tick();
      const id = setInterval(tick, 1000);
      stopClock = () => { clearInterval(id); stopClock = () => {}; };
    }

    $("quiz-view").append(form);
    updateBar();
    if (timed) startClock();
  }

  async function showResult(quiz, answers, auto = false) {
    open(`${quiz.subject}: ${titleOf(quiz)}`);
    if (auto) $("quiz-view").append(make("p", "⏱ Time is over. Your answers were submitted automatically.", "not-done"));
    try {
      // The database releases the answers only after this student has submitted.
      const key = await readKey(quiz.id);
      const right = score(answers, key);
      percents.set(quiz.id, percentOf(right, key.length));
      reportQuizzes();
      const percent = percentOf(right, key.length);
      const ring = make("div", "", percent >= PASS ? "ring" : "ring low");
      const ringText = make("span", "0%");
      ring.append(ringText);
      const t0 = performance.now();
      (function spin(now) {
        const t = Math.min(1, (now - t0) / 1100);
        const v = Math.round(percent * (1 - Math.pow(1 - t, 3)));
        ring.style.setProperty("--p", v);
        ringText.textContent = `${v}%`;
        if (t < 1) requestAnimationFrame(spin);
      })(t0);
      const note = percent === 100 ? "💯 Perfect! Superstar!" : percent >= PASS ? "🎉 Great job!"
        : percent >= 50 ? "👍 Good try. A little more practice!" : "💪 Keep going. You will get there!";
      $("quiz-view").append(ring, make("p", note, "result-note"),
        make("p", `Your score: ${right} out of ${key.length}`, "score"),
        ...(quiz.maxMarks ? [make("p", `Marks: ${round(right / key.length * quiz.maxMarks)} out of ${quiz.maxMarks}`, "score")] : []),
        passed(right, key.length) ? make("p", "✔ Test completed. Well done! 🎉", "done")
          : make("p", `You need ${PASS}% to complete this test. Ask your teacher to allow a retake.`));
      if (passed(right, key.length)) document.dispatchEvent(new CustomEvent("student-celebrate"));
      quiz.questions.forEach((question, i) => {
        const right = answers[i] === key[i];
        const box = make("div", "", `question ${right ? "right" : "wrong"}`);
        box.style.setProperty("--d", `${Math.min(i, 12) * 60}ms`);
        box.append(make("strong", `${i + 1}. ${question.q}`),
          make("div", `${right ? "✔" : "✘"} Your answer: ${question.options[answers[i]] ?? "none"}`));
        if (!right) box.append(make("div", `Correct answer: ${question.options[key[i]]}`));
        $("quiz-view").append(box);
      });
    } catch (err) {
      $("quiz-status").textContent = friendlyError(err.code);
    }
  }

  await Promise.all([
    loadPapers().catch((err) => ($("subject-status").textContent = friendlyError(err.code))),
    loadQuizzes().catch((err) => {
      report({ mcq: { problem: friendlyError(err.code) } });
      $("subject-status").textContent = friendlyError(err.code);
    })
  ]);
}
