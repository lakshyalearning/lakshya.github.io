// MCQ tests and question papers on the student page.
import { db, store, friendlyError, fillTable, fileLink, paperLink } from "./auth.js";
import { SUBJECTS, LETTERS, score } from "./tests.js";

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

export async function loadStudentTests(uid, grade) {
  const access = await store.getDoc(store.doc(db, "access", uid));
  const allowed = access.exists() ? access.data().subjects : [];
  const subjects = SUBJECTS.filter((s) => allowed.includes(s));
  $("subjects").replaceChildren(...subjects.map((s) => make("li", s)));
  $("no-subjects").hidden = subjects.length > 0;

  // One request per subject, asking only for what the rules allow this student to see.
  const visible = async (name) => (await Promise.all(subjects.map((subject) => store.getDocs(store.query(
    store.collection(db, name), store.where("grade", "==", grade),
    store.where("subject", "==", subject), store.where("visible", "==", true))))))
    .flatMap((result) => result.docs.map((d) => ({ id: d.id, ...d.data() })));

  const bySubject = (a, b) => SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject) || a.title.localeCompare(b.title);

  async function loadPapers() {
    const papers = (await visible("papers")).sort(bySubject);
    $("papers-tab").hidden = !papers.length;
    fillTable($("paper-rows"), papers.map((p) => {
      if (!p.hasFile) return [p.subject, p.title, paperLink(p.url)];
      const get = button("Get file", async () => {
        get.disabled = true;
        try {
          const file = await store.getDoc(store.doc(db, "paperFiles", p.id));
          get.replaceWith(fileLink(file.data()));
        } catch (err) {
          get.textContent = friendlyError(err.code);
        }
      });
      return [p.subject, p.title, get];
    }), "No question papers yet.");
  }

  async function loadQuizzes() {
    const quizzes = (await visible("quizzes")).sort(bySubject);
    const mine = await store.getDocs(store.query(store.collection(db, "attempts"), store.where("uid", "==", uid)));
    const attempts = new Map(mine.docs.map((d) => [d.data().quizId, d.data()]));
    $("mcq-tab").hidden = !quizzes.length;
    $("quiz-view").replaceChildren();
    $("quiz-list").hidden = false;
    fillTable($("quiz-rows"), quizzes.map((quiz) => {
      const attempt = attempts.get(quiz.id);
      const action = attempt
        ? button("View result", () => showResult(quiz, attempt.answers))
        : button("Start test", () => showTest(quiz));
      return [quiz.subject, quiz.title, String(quiz.questions.length), action];
    }), "No tests yet.");
  }

  function open(title) {
    $("quiz-list").hidden = true;
    const back = button("← Back to tests", () => loadQuizzes().catch((err) => ($("quiz-status").textContent = friendlyError(err.code))));
    $("quiz-status").textContent = "";
    $("quiz-view").replaceChildren(back, make("h3", title));
  }

  function showTest(quiz) {
    open(`${quiz.subject}: ${quiz.title}`);
    const form = document.createElement("form");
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
        label.append(radio, make("span", `${LETTERS[j]}) ${option}`));
        set.append(label);
      });
      form.append(set);
    });
    const submit = make("button", "Submit answers", "btn dark");
    form.append(make("p", "You can submit this test only once."), submit);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!confirm("Submit your answers? You cannot change them afterwards.")) return;
      submit.disabled = true;
      const answers = quiz.questions.map((_, i) => Number(new FormData(form).get(`q${i}`)));
      try {
        await store.setDoc(store.doc(db, "attempts", `${uid}_${quiz.id}`),
          { uid, quizId: quiz.id, answers, createdAt: store.serverTimestamp() });
        await showResult(quiz, answers);
      } catch (err) {
        submit.disabled = false;
        $("quiz-status").textContent = friendlyError(err.code);
      }
    });
    $("quiz-view").append(form);
  }

  async function showResult(quiz, answers) {
    open(`${quiz.subject}: ${quiz.title}`);
    try {
      // The database releases the answers only after this student has submitted.
      const key = (await store.getDoc(store.doc(db, "keys", quiz.id))).data().answers;
      $("quiz-view").append(make("p", `Your score: ${score(answers, key)} out of ${key.length}`, "score"));
      quiz.questions.forEach((question, i) => {
        const right = answers[i] === key[i];
        const box = make("div", "", `question ${right ? "right" : "wrong"}`);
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
    loadQuizzes().catch((err) => ($("subject-status").textContent = friendlyError(err.code)))
  ]);
}
