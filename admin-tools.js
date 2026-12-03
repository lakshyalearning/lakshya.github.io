// Admin controls: visible subjects, MCQ tests, question papers and scores.
import { db, store, friendlyError, GRADES, fillTable, fileLink, paperLink } from "./auth.js";
import { SUBJECTS, LETTERS, SAMPLE_TESTS, parseQuestions, csvToText, linesToText, score } from "./tests.js";
import { pdfLines } from "./pdf-questions.js";
import { prepareUpload } from "./files.js";
import { addLogo } from "./stamp.js";
import { button } from "./student-tests.js";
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
      q.grade, q.subject, q.title, String(q.questions.length), q.visible ? "Visible" : "Hidden",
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

  $("quiz-form").addEventListener("submit", (event) => {
    event.preventDefault();
    run("quiz-status", async () => {
      const parsed = parseQuestions($("quiz-text").value);
      const details = { grade: $("quiz-grade").value, subject: $("quiz-subject").value,
        title: $("quiz-title").value.trim(), visible: $("quiz-visible").checked };
      if (!details.title) throw new Error("Please enter a test name.");
      $("quiz-button").disabled = true;
      try {
        await addQuiz(details, parsed);
        $("quiz-title").value = "";
        $("quiz-text").value = "";
        say("quiz-status", `Test added with ${parsed.questions.length} question(s).`);
        await loadQuizzes();
      } finally {
        $("quiz-button").disabled = false;
      }
    });
  });

  // Puts five ready-made questions in the box, to show the format.
  $("quiz-sample-text").addEventListener("click", () => {
    const rows = SAMPLE_TESTS["Maths"];
    $("quiz-text").value = rows.questions.map((item, i) => [
      `${i + 1}. ${item.q}`, ...item.options.map((o, j) => `${LETTERS[j]}) ${o}`), `Answer: ${LETTERS[rows.answers[i]]}`
    ].join("\n")).join("\n\n");
  });

  // Loads questions from a PDF, .txt or .csv file into the box, so they can be checked before saving.
  $("quiz-file").addEventListener("change", () => run("quiz-status", async () => {
    const file = $("quiz-file").files[0];
    if (!file) return;
    if (file.size > 5000000) throw new Error("That file is too big. Please keep it under 5 MB.");
    let text;
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      say("quiz-status", "Reading the PDF…");
      const lines = await pdfLines(file);
      if (!lines.length) throw new Error("No text found in this PDF. It may be a scan or photo. Please use a typed PDF, or a .txt or .csv file.");
      text = linesToText(lines);
    } else {
      text = await file.text();
      if (/\.csv$/i.test(file.name)) text = csvToText(text);
    }
    const count = parseQuestions(text).questions.length;
    $("quiz-text").value = text;
    if (!$("quiz-title").value.trim()) $("quiz-title").value = file.name.replace(/\.[^.]+$/, "").slice(0, 100);
    say("quiz-status", `${count} question(s) loaded from ${file.name}. Choose the grade, subject and test name, then press Add test.`);
  }).finally(() => { $("quiz-file").value = ""; }));

  $("quiz-template").addEventListener("click", () => {
    const csv = "Question,A,B,C,D,Answer\n\"What is 5 x 6?\",11,30,56,25,B\n\"What is 9 + 8?\",15,16,17,18,C\n";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
    link.download = "mcq-template.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  });

  $("sample-form").addEventListener("submit", (event) => {
    event.preventDefault();
    run("quiz-status", async () => {
      const grade = $("sample-grade").value;
      $("sample-button").disabled = true;
      try {
        await loadQuizzes();
        let added = 0;
        for (const subject of SUBJECTS) {
          const id = `sample-${grade}-${subject}`.replace(/\s+/g, "-").toLowerCase();
          if (quizzes.some((q) => q.id === id)) continue;
          await addQuiz({ grade, subject, title: "Sample test", visible: false }, SAMPLE_TESTS[subject], id);
          added += 1;
        }
        say("quiz-status", added ? `${added} sample test(s) added as Hidden. View them, then press Show.` : "Those sample tests already exist.");
        await loadQuizzes();
      } finally {
        $("sample-button").disabled = false;
      }
    });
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
