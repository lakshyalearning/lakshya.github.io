// Admin "Progress" tab: one student at a time, subject by subject.
import { db, store, friendlyError, fillTable } from "./auth.js";
import { score } from "./tests.js";
import { KINDS, passed, makePart, chapterPart, subjectsIn, progressBars } from "./progress.js";
import { button } from "./student-tests.js";

const $ = (id) => document.getElementById(id);
const say = (text) => { $("progress-status").textContent = text; };
const problem = (err) => say(typeof err.code === "string" ? friendlyError(err.code) : err.message);
const docs = (result) => result.docs.map((d) => ({ id: d.id, ...d.data() }));

const make = (tag, className, text = "") => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
};

export function setupAdminProgress() {
  let people = new Map();
  let latest = 0;

  function clear() {
    $("progress-overview").replaceChildren();
    $("progress-chapters").replaceChildren();
    $("progress-detail").hidden = true;
  }

  async function show() {
    const uid = $("progress-student").value;
    const request = ++latest;
    clear();
    if (!uid) return say("");
    say("Loading…");
    const student = people.get(uid);
    const ofStudent = (name) => store.getDocs(store.query(store.collection(db, name), store.where("uid", "==", uid)));
    const ofGrade = (name) => store.getDocs(store.query(store.collection(db, name), store.where("grade", "==", student.grade)));
    const [access, saved, lessons, quizzes, keys, attempts, papers, sheets] = await Promise.all([
      store.getDoc(store.doc(db, "access", uid)),
      store.getDoc(store.doc(db, "chapterProgress", uid)),
      ofGrade("lessons"), ofGrade("quizzes"), store.getDocs(store.collection(db, "keys")),
      ofStudent("attempts"), ofGrade("papers"), ofStudent("worksheetDone")
    ]);
    // Another student may have been chosen while this one was loading.
    if (request !== latest) return;
    say("");

    const enabled = access.exists() ? access.data().subjects : [];
    // The same tests and worksheets that the student can see.
    const visible = (result) => docs(result).filter((x) => x.visible && enabled.includes(x.subject));
    const answers = new Map(docs(keys).map((k) => [k.id, k.answers]));
    const completedTests = docs(attempts).filter((a) => {
      const key = answers.get(a.quizId);
      return key && passed(score(a.answers, key), key.length);
    }).map((a) => a.quizId);
    const completedSheets = docs(sheets);
    const paperList = visible(papers);
    const chosen = new Set(saved.exists() ? saved.data().chapters : []);
    const data = {
      chapters: chapterPart(docs(lessons), chosen),
      mcq: makePart(visible(quizzes), completedTests),
      sheets: makePart(paperList, completedSheets.map((s) => s.paperId))
    };
    const names = subjectsIn(enabled, KINDS.map(({ key }) => data[key]));

    function drawBars() {
      $("progress-overview").replaceChildren(...names.map((subject) => {
        const card = make("div", "");
        card.append(make("h3", "", subject), ...progressBars(subject, data));
        return card;
      }));
    }

    // Writes one at a time, so quick clicks are saved in the right order.
    let saving = Promise.resolve();
    const groups = names.map((subject) => {
      const chapters = data.chapters.items.filter((c) => c.subject === subject);
      if (!chapters.length) return null;
      const group = make("fieldset", "chapter-group");
      group.append(make("legend", "", subject), ...chapters.map((chapter) => {
        const label = make("label", "");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = chosen.has(chapter.id);
        box.addEventListener("change", () => {
          box.checked ? chosen.add(chapter.id) : chosen.delete(chapter.id);
          data.chapters.done = new Set(chosen);
          drawBars();
          const list = [...chosen];
          saving = saving.then(async () => {
            await store.setDoc(store.doc(db, "chapterProgress", uid), { chapters: list });
            say(`Saved for ${student.studentName}.`);
          }).catch(async (err) => {
            await show().catch(() => {});
            problem(err);
          });
        });
        label.append(box, make("span", "", chapter.name));
        return label;
      }));
      return group;
    }).filter(Boolean);

    drawBars();
    if (!names.length) say("No subjects or lessons for this student yet.");
    $("progress-chapters").replaceChildren(...(groups.length ? groups
      : [make("p", "", `No lessons added for ${student.grade} yet. Add them in the Lessons tab.`)]));

    const titles = new Map(docs(papers).map((p) => [p.id, p]));
    fillTable($("progress-sheet-rows"), completedSheets.filter((s) => titles.has(s.paperId)).map((s) => {
      const paper = titles.get(s.paperId);
      return [`${paper.subject}: ${paper.title}`, `${s.marks} / ${s.total}`, button("Undo", async () => {
        if (!confirm(`Mark "${paper.title}" as not completed for ${student.studentName}?`)) return;
        try {
          await store.deleteDoc(store.doc(db, "worksheetDone", s.id));
          await show();
        } catch (err) {
          problem(err);
        }
      })];
    }), "No worksheets completed yet.");
    $("progress-detail").hidden = false;
  }

  const refresh = () => show().catch(problem);
  $("progress-student").addEventListener("change", refresh);
  // Opening the tab again picks up new lessons, scores and worksheets.
  document.querySelector('[data-tab="progress"]').addEventListener("click", refresh);

  return function load(students) {
    people = students;
    const chosen = $("progress-student").value;
    const options = [...people].sort((a, b) => a[1].studentName.localeCompare(b[1].studentName))
      .map(([uid, s]) => new Option(`${s.studentName} (${s.grade})`, uid));
    $("progress-student").replaceChildren(new Option("Select a student", ""), ...options);
    $("progress-student").value = people.has(chosen) ? chosen : "";
    refresh();
  };
}
