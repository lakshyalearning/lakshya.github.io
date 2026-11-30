// Progress and level for each subject: chapters, MCQ tests and worksheets.
import { SUBJECTS } from "./tests.js";

// An MCQ test or worksheet is completed with this percentage or more.
export const PASS = 80;
export const passed = (marks, total) => total > 0 && marks * 100 >= total * PASS;
export const percentOf = (marks, total) => Math.floor(marks * 100 / total);

export const KINDS = [
  { key: "chapters", label: "Chapters", none: "No chapters yet" },
  { key: "mcq", label: "MCQ tests", none: "No tests yet" },
  { key: "sheets", label: "Worksheets", none: "No worksheets yet" }
];

// Lessons typed earlier as "Math" belong with Maths.
export const subjectName = (name) => (/^maths?$/i.test(name.trim()) ? "Maths" : name.trim());
export const chapterKey = (subject, chapter) =>
  `${subjectName(subject)}|${chapter.trim().replace(/\s+/g, " ").toLowerCase()}`;

// A "part" is { items: [{ subject, id, name }], done: Set of ids }.
export const makePart = (items, done) => ({ items, done: new Set(done) });

// One item per chapter, even when it was taught on several dates. Oldest first.
export function chapterPart(lessons, done) {
  const chapters = new Map();
  for (const lesson of [...lessons].sort((a, b) => a.date.localeCompare(b.date))) {
    const id = chapterKey(lesson.subject, lesson.chapter);
    if (!chapters.has(id)) chapters.set(id, { id, subject: subjectName(lesson.subject), name: lesson.chapter });
  }
  return makePart([...chapters.values()], done);
}

export function subjectsIn(enabled, parts) {
  const found = new Set([...enabled, ...parts.flatMap((part) => (part?.items || []).map((item) => item.subject))]);
  return [...SUBJECTS.filter((s) => found.has(s)), ...[...found].filter((s) => !SUBJECTS.includes(s)).sort()];
}

function level(done, total) {
  const percent = percentOf(done, total);
  if (percent === 100) return "Level 4: Champion";
  if (percent >= 80) return "Level 3: Advanced";
  if (percent >= 40) return "Level 2: Learner";
  if (done > 0) return "Level 1: Beginner";
  return "Not started";
}

const make = (tag, className, text = "") => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
};

// The three bars of one subject. `data` holds one part for each kind.
export function progressBars(subject, data) {
  return KINDS.map(({ key, label, none }) => {
    const part = data[key];
    const items = (part?.items || []).filter((item) => item.subject === subject);
    const total = items.length;
    const done = items.filter((item) => part.done.has(item.id)).length;
    const percent = total ? percentOf(done, total) : 0;

    const row = make("div", `progress-row ${key}`);
    const head = make("div", "progress-line");
    head.append(make("strong", "", label), make("span", "", total ? `${done} of ${total} completed` : ""));
    const track = make("div", "track");
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", `${subject} ${label}`);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(percent));
    const fill = make("div", "fill");
    fill.style.width = `${percent}%`;
    track.append(fill);
    const foot = make("div", "progress-line");
    const status = !part ? "Loading…" : part.problem || (total ? level(done, total) : none);
    foot.append(make("span", "level", status), make("span", "", total ? `${percent}%` : ""));
    row.append(head, track, foot);
    return row;
  });
}

// The "My progress" card on the student page. Call the result with new data as it arrives.
export function progressCard(tabs, bars) {
  const data = { subjects: [] };
  let active = null;

  function render() {
    const parts = KINDS.map(({ key }) => data[key]);
    const names = subjectsIn(data.subjects, parts);
    const shown = names.includes(active) ? active : names[0];
    tabs.replaceChildren(...names.map((name) => {
      const tab = make("button", "", name);
      tab.type = "button";
      tab.setAttribute("aria-pressed", name === shown);
      tab.addEventListener("click", () => {
        active = name;
        render();
        tabs.querySelector('[aria-pressed="true"]').focus();
      });
      return tab;
    }));
    if (shown) return bars.replaceChildren(...progressBars(shown, data));
    const problem = parts.find((part) => part?.problem)?.problem;
    const waiting = parts.some((part) => !part);
    bars.replaceChildren(make("p", "", problem || (waiting ? "Loading…"
      : "Your progress will appear when the academy adds lessons or enables subjects.")));
  }

  render();
  return (update) => {
    Object.assign(data, update);
    render();
  };
}
