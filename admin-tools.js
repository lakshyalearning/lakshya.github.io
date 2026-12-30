// Admin controls: visible subjects, MCQ tests, question papers and scores.
import { db, store, friendlyError, GRADES, fillTable, fileLink, paperLink } from "./auth.js";
import { SUBJECTS, LETTERS, parseQuestions, linesToText, questionsToText, readHeader, score } from "./tests.js";
import { pdfLines, wordLines } from "./pdf-questions.js";
import { prepareUpload } from "./files.js";
import { addLogo } from "./stamp.js";
import { button } from "./student-tests.js";
import { addFilters } from "./filters.js";
import { setupAdminProgress } from "./admin-progress.js";
import { setupAdminMaterials } from "./admin-materials.js";

const $ = (id) => document.getElementById(id);
const say = (id, text) => { $(id).textContent = text; };
const list = async (name) => (await store.getDocs(store.collection(db, name))).docs.map((d) => ({ id: d.id, ...d.data() }));
const order = (a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade)
  || SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject) || a.title.localeCompare(b.title);

export function setupAdminTools() {
  let people = new Map();
  let quizzes = [];
  const loadProgress = setupAdminProgress();
  const loadMaterials = setupAdminMaterials();

  document.querySelectorAll("select[data-grades]").forEach((s) => s.append(...GRADES.map((g) => new Option(g))));
  document.querySelectorAll("select[data-subjects]").forEach((s) => s.append(...SUBJECTS.map((x) => new Option(x))));

  // Runs an action and shows any problem in the chosen status line.
  const run = async (status, action) => {
    try { await action(); } catch (err) {
      say(status, typeof err.code === "string" ? friendlyError(err.code) : err.message);
    }
  };

  // ---------- which subjects each student can see ----------
  let access = new Map();
  // Headings come from the same list as the checkboxes, so they always line up.
  $("access-head").replaceChildren(...["Student", "Grade", ...SUBJECTS].map((text) => {
    const cell = document.createElement("th");
    cell.textContent = text;
    return cell;
  }));
  function renderAccess() {
    const query = $("access-search").value.trim().toLowerCase();
    const found = [...people].filter(([, s]) => `${s.studentName} ${s.grade} ${s.email}`.toLowerCase().includes(query));
    fillTable($("access-rows"), found.map(([uid, s]) => {
      const boxes = SUBJECTS.map((subject) => {
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = (access.get(uid) || []).includes(subject);
        box.setAttribute("aria-label", `${subject} for ${s.studentName}`);
        box.addEventListener("change", () => run("access-status", async () => {
          const chosen = new Set(access.get(uid) || []);
          box.checked ? chosen.add(subject) : chosen.delete(subject);
          const subjects = SUBJECTS.filter((x) => chosen.has(x));
          access.set(uid, subjects);
          try {
            await store.setDoc(store.doc(db, "access", uid), { subjects });
            say("access-status", `Saved for ${s.studentName}.`);
          } catch (err) {
            await loadAccess();
            throw err;
          }
        }));
        return box;
      });
      return [s.studentName, s.grade, ...boxes];
    }), "No students found.");
  }
  async function loadAccess() {
    access = new Map((await list("access")).map((a) => [a.id, a.subjects]));
    renderAccess();
  }

  // ---------- show, hide and delete shared by tests and papers ----------
  const toggle = (name, item, status, reload) => button(item.visible ? "Hide" : "Show", () => run(status, async () => {
    await store.updateDoc(store.doc(db, name, item.id), { visible: !item.visible });
    say(status, item.visible ? "Hidden from students." : "Now visible to students.");
    await reload();
  }));
  const group = (...items) => {
    const span = document.createElement("span");
    span.className = "row-actions";
    span.append(...items);
    return span;
  };

  // ---------- MCQ tests ----------
  async function addQuiz(details, { questions, answers }, id) {
    const quiz = id ? store.doc(db, "quizzes", id) : store.doc(store.collection(db, "quizzes"));
    const batch = store.writeBatch(db);
    batch.set(quiz, { ...details, questions, createdAt: store.serverTimestamp() });
    batch.set(store.doc(db, "keys", quiz.id), { answers });
    await batch.commit();
  }

  async function preview(quiz) {
    const key = (await store.getDoc(store.doc(db, "keys", quiz.id))).data().answers;
    const title = document.createElement("h3");
    title.textContent = `${quiz.grade} · ${quiz.subject}: ${quiz.title}`;
    $("quiz-preview").replaceChildren(title, ...quiz.questions.map((question, i) => {
      const box = document.createElement("div");
      box.className = "preview-question";
      box.textContent = [`${i + 1}. ${question.q}`,
        ...question.options.map((o, j) => `${LETTERS[j]}) ${o}${key[i] === j ? "  ✔" : ""}`)].join("\n");
      return box;
    }));
  }

  async function loadQuizzes() {
    quizzes = (await list("quizzes")).sort(order);
    fillTable($("quiz-rows"), quizzes.map((q) => [
      q.grade, q.subject, q.chapter ? `${q.chapter}: ${q.title}` : q.title,
      [String(q.questions.length), q.maxMarks && `${q.maxMarks} marks`, q.minutes && `${q.minutes} min`].filter(Boolean).join(" · "),
      q.visible ? "Visible" : "Hidden",
      group(
        button("View", () => run("quiz-status", () => preview(q))),
        toggle("quizzes", q, "quiz-status", loadQuizzes),
        button("Delete", () => run("quiz-status", async () => {
          if (!confirm(`Delete "${q.title}" for ${q.grade}? Its scores are deleted too.`)) return;
          const done = await store.getDocs(store.query(store.collection(db, "attempts"), store.where("quizId", "==", q.id)));
          for (const d of done.docs) await store.deleteDoc(d.ref);
          await store.deleteDoc(store.doc(db, "keys", q.id));
          await store.deleteDoc(store.doc(db, "quizzes", q.id));
          $("quiz-preview").replaceChildren();
          say("quiz-status", "Test deleted.");
          await Promise.all([loadQuizzes(), loadScores()]);
        })))
    ]), "No tests yet.");
  }

  try {
    const last = JSON.parse(localStorage.getItem("lakshyaTestDefaults") || "{}");
    $("quiz-marks").value = last.marks || "";
    $("quiz-minutes").value = last.minutes || "";
  } catch {}

  // Adding a test has two steps: "Check questions" shows what will be saved, then "Save this test".
  const MAX_QUESTIONS = 20;
  let mode = "type";
  let pending = null;

  const showMode = (next) => {
    mode = next;
    document.querySelectorAll("#quiz-mode button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    $("quiz-type").hidden = mode !== "type";
    $("quiz-upload").hidden = mode !== "file";
    hideReview();
  };
  const hideReview = () => { pending = null; $("quiz-review").hidden = true; };
  document.querySelectorAll("#quiz-mode button").forEach((b) => b.addEventListener("click", () => showMode(b.dataset.mode)));
  $("quiz-form").addEventListener("input", hideReview);

  // Gets the question text from the box, or from the chosen PDF or Word file.
  async function questionText() {
    if (mode === "type") return { text: $("quiz-text").value, header: readHeader($("quiz-text").value.split("\n")) };
    const file = $("quiz-file").files[0];
    if (!file) throw new Error("Please choose a PDF or Word file.");
    if (file.size > 5000000) throw new Error("That file is too big. Please keep it under 5 MB.");
    say("quiz-status", "Reading the file…");
    let lines;
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      lines = await pdfLines(file);
      if (!lines.length) throw new Error("No text found in this PDF. It may be a scan or photo. Please use a typed PDF or a Word file.");
    } else if (/\.docx$/i.test(file.name)) {
      lines = await wordLines(file);
    } else {
      throw new Error("Please choose a PDF or a Word .docx file. (Old .doc files: open in Word and Save As .docx.)");
    }
    const text = linesToText(lines);
    if (!text) {
      const seen = lines.map((l) => l.trim()).filter(Boolean).slice(0, 6).join(" | ").slice(0, 300);
      throw new Error(`I could read the file but found no questions in it. Each question needs options like "A) ..." to "D) ..." and an "Answer: B" line. This is what I read at the start: ${seen}`);
    }
    return { text, header: readHeader(lines) };
  }

  function showReview(details, parsed) {
    pending = { details, parsed };
    const extras = [details.chapter && `Chapter: ${details.chapter}`, details.maxMarks && `Maximum marks: ${details.maxMarks}`,
      details.minutes && `Time: ${details.minutes} minutes`].filter(Boolean).join(" · ");
    $("quiz-review-head").textContent = `${details.grade} · ${details.subject} · "${details.title}": ${parsed.questions.length} question(s)${extras ? `. ${extras}` : ""}. Tick the correct answer for each question (if it is not ticked already).`;
    $("quiz-review-list").replaceChildren(...parsed.questions.map((question, i) => {
      const box = document.createElement("fieldset");
      box.className = "preview-question review-question";
      const legend = document.createElement("legend");
      legend.textContent = `${i + 1}. ${question.q}`;
      box.append(legend, ...question.options.map((option, j) => {
        const label = document.createElement("label");
        label.className = "review-option";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = `answer-${i}`;
        radio.checked = parsed.answers[i] === j;
        radio.addEventListener("change", () => { parsed.answers[i] = j; box.classList.remove("missing"); });
        const text = document.createElement("span");
        text.textContent = `${LETTERS[j]}) ${option}`;
        label.append(radio, text);
        return label;
      }));
      return box;
    }));
    $("quiz-review").hidden = false;
    $("quiz-review").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("quiz-form").addEventListener("submit", (event) => {
    event.preventDefault();
    run("quiz-status", async () => {
      hideReview();
      const details = { grade: $("quiz-grade").value, subject: $("quiz-subject").value,
        title: $("quiz-title").value.trim(), visible: $("quiz-visible").checked };
      if (!details.title) throw new Error("Please enter a test name.");
      // Lines such as "Chapter: ...", "Maximum Marks: 20" and "Time: 30 Minutes" in the questions fill the boxes.
      $("quiz-button").disabled = true;
      let text;
      try {
        const read = await questionText();
        text = read.text;
        if (read.header.chapter) $("quiz-chapter").value = read.header.chapter;
        if (read.header.maxMarks) $("quiz-marks").value = read.header.maxMarks;
        if (read.header.minutes) $("quiz-minutes").value = read.header.minutes;
      } finally {
        $("quiz-button").disabled = false;
      }
      // Chapter, marks and time are optional; they are saved only when filled in.
      const chapter = $("quiz-chapter").value.trim();
      const maxMarks = Number($("quiz-marks").value);
      const minutes = Number($("quiz-minutes").value);
      if (chapter) details.chapter = chapter;
      if ($("quiz-marks").value.trim()) {
        if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) throw new Error("Maximum marks must be a whole number from 1 to 1000.");
        details.maxMarks = maxMarks;
      }
      if ($("quiz-minutes").value.trim()) {
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 300) throw new Error("Time must be a whole number of minutes from 1 to 300.");
        details.minutes = minutes;
      }
      $("quiz-button").disabled = true;
      try {
        const parsed = parseQuestions(text, MAX_QUESTIONS, true);
        showReview(details, parsed);
        const missing = parsed.answers.filter((a) => a < 0).length;
        say("quiz-status", missing
          ? `Nothing is saved yet. ${missing} question(s) have no correct answer. Tick the right answer for each, then press Save this test.`
          : "Nothing is saved yet. Please check the questions below, then press Save this test.");
      } finally {
        $("quiz-button").disabled = false;
      }
    });
  });

  $("quiz-confirm").addEventListener("click", () => run("quiz-status", async () => {
    if (!pending) return;
    const { details, parsed } = pending;
    const first = parsed.answers.indexOf(-1);
    if (first >= 0) {
      const boxes = $("quiz-review-list").children;
      [...boxes].forEach((box, i) => box.classList.toggle("missing", parsed.answers[i] < 0));
      boxes[first].scrollIntoView({ behavior: "smooth", block: "center" });
      throw new Error(`Please tick the correct answer for question ${first + 1}${parsed.answers.filter((a) => a < 0).length > 1 ? " and the other marked questions" : ""}.`);
    }
    $("quiz-confirm").disabled = true;
    try {
      await addQuiz(details, parsed);
      // Marks and time stay filled in (and are remembered on this device) for the next test.
      try { localStorage.setItem("lakshyaTestDefaults", JSON.stringify({ marks: $("quiz-marks").value, minutes: $("quiz-minutes").value })); } catch {}
      $("quiz-title").value = $("quiz-text").value = $("quiz-file").value = $("quiz-chapter").value = "";
      hideReview();
      say("quiz-status", `Test saved with ${parsed.questions.length} question(s).`);
      await loadQuizzes();
    } finally {
      $("quiz-confirm").disabled = false;
    }
  }));

  // Lets the admin fix a mistake: the questions go back into the typing box.
  $("quiz-edit").addEventListener("click", () => {
    if (pending) $("quiz-text").value = questionsToText(pending.parsed);
    showMode("type");
    say("quiz-status", "");
    $("quiz-text").focus();
  });

  // ---------- question papers ----------
  async function loadPapers() {
    const papers = (await list("papers")).sort(order);
    fillTable($("paper-rows"), papers.map((p) => {
      let open = paperLink(p.url);
      if (p.hasFile) {
        open = button("Get file", () => run("paper-status", async () => {
          const file = await store.getDoc(store.doc(db, "paperFiles", p.id));
          open.replaceWith(fileLink(file.data()));
        }));
      }
      return [p.grade, p.subject, p.title, open, p.visible ? "Visible" : "Hidden", group(
        toggle("papers", p, "paper-status", loadPapers),
        button("Delete", () => run("paper-status", async () => {
          if (!confirm(`Delete "${p.title}" for ${p.grade}?`)) return;
          const batch = store.writeBatch(db);
          batch.delete(store.doc(db, "papers", p.id));
          if (p.hasFile) batch.delete(store.doc(db, "paperFiles", p.id));
          await batch.commit();
          say("paper-status", "Question paper deleted.");
          await loadPapers();
        })))];
    }), "No question papers yet.");
  }

  $("paper-form").addEventListener("submit", (event) => {
    event.preventDefault();
    run("paper-status", async () => {
      const chosen = $("paper-file").files[0];
      const url = $("paper-url").value.trim();
      const title = $("paper-title").value.trim();
      if (!title) throw new Error("Please enter a paper name.");
      if (!chosen === !url) throw new Error("Add either a file or a link (one of the two).");
      $("paper-button").disabled = true;
      try {
        say("paper-status", "Uploading…");
        const file = chosen ? await prepareUpload(await addLogo(chosen)) : null;
        const paper = store.doc(store.collection(db, "papers"));
        const batch = store.writeBatch(db);
        batch.set(paper, { grade: $("paper-grade").value, subject: $("paper-subject").value, title, url,
          hasFile: !!file, visible: true, createdAt: store.serverTimestamp() });
        if (file) batch.set(store.doc(db, "paperFiles", paper.id), file);
        await batch.commit();
        $("paper-title").value = $("paper-url").value = $("paper-file").value = "";
        say("paper-status", "Question paper added.");
        await loadPapers();
      } finally {
        $("paper-button").disabled = false;
      }
    });
  });

  // ---------- MCQ scores ----------
  async function loadScores() {
    const latest = await store.getDocs(store.query(store.collection(db, "attempts"),
      store.orderBy("createdAt", "desc"), store.limit(100)));
    const keys = new Map((await list("keys")).map((k) => [k.id, k.answers]));
    const tests = new Map((await list("quizzes")).map((q) => [q.id, q]));
    fillTable($("score-rows"), latest.docs.map((d) => {
      const a = d.data();
      const student = people.get(a.uid) || {};
      const quiz = tests.get(a.quizId);
      const key = keys.get(a.quizId);
      return [a.createdAt ? a.createdAt.toDate().toLocaleDateString("en-GB") : "",
        student.studentName || "Unknown", student.grade, quiz?.subject, quiz?.title || "Deleted test",
        key ? `${score(a.answers, key)} / ${key.length}` : "",
        button("Allow retake", () => run("score-status", async () => {
          if (!confirm(`Remove this score so ${student.studentName || "the student"} can take the test again?`)) return;
          await store.deleteDoc(d.ref);
          await loadScores();
        }))];
    }), "No tests taken yet.");
  }

  $("access-search").addEventListener("input", renderAccess);
  // When a student's grade is changed or the student is deleted, refresh the tables that show them.
  document.addEventListener("students-changed", () => { renderAccess(); run("score-status", loadScores); });

  // Grade and subject filters above the tables.
  addFilters($("access-rows"), { grade: 1 });
  addFilters($("quiz-rows"), { grade: 0, subject: 1, search: true });
  addFilters($("paper-rows"), { grade: 0, subject: 1, search: true });
  addFilters($("score-rows"), { grade: 2, subject: 3, search: true });

  // Called after the admin has been confirmed and the students are loaded.
  return function load(students) {
    people = students;
    run("access-status", loadAccess);
    run("quiz-status", loadQuizzes);
    run("paper-status", loadPapers);
    run("score-status", loadScores);
    loadProgress(students);
    loadMaterials();
  };
}
