// Lessons Plan on the student page: subject tabs, chapter list and chapter details.
import { db, store, friendlyError, paperLink, showDate } from "./auth.js";
import { SUBJECTS } from "./tests.js";
import { chapterKey, subjectName } from "./progress.js";
import { openViewer, viewable } from "./viewer.js";

const $ = (id) => document.getElementById(id);

const make = (tag, className, text = "") => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
};
const press = (className, onClick) => {
  const el = make("button", className);
  el.type = "button";
  el.addEventListener("click", onClick);
  return el;
};
const count = (number, word) => `${number} ${word}${number === 1 ? "" : "s"}`;

export function setupLessons() {
  let lessons = [];
  let materials = [];
  let enabled = null; // subjects the admin switched on, once known
  let materialProblem = "";
  let lessonStatus = "Loading lessons…";
  let completed = new Set();
  let activeSubject = null;
  let activeChapter = null;
  let opened = false; // on narrow screens: showing one chapter instead of the list

  // Subject -> its chapters, numbered in the order they were first taught.
  function chaptersBySubject() {
    const chapters = new Map();
    const chapterOf = (entry) => {
      const id = chapterKey(entry.subject, entry.chapter);
      if (!chapters.has(id)) {
        chapters.set(id, { id, subject: subjectName(entry.subject), name: entry.chapter, dates: [], papers: [], materials: [] });
      }
      return chapters.get(id);
    };
    for (const lesson of [...lessons].sort((a, b) => a.date.localeCompare(b.date))) {
      const chapter = chapterOf(lesson);
      if (!chapter.dates.includes(lesson.date)) chapter.dates.push(lesson.date);
      if (/^https:\/\//i.test(lesson.paperUrl || "")) chapter.papers.push(lesson);
    }
    const age = (m) => m.createdAt?.toMillis() || 0;
    for (const material of [...materials].sort((a, b) => age(a) - age(b))) chapterOf(material).materials.push(material);

    const groups = new Map(SUBJECTS.map((s) => [s, []]));
    for (const chapter of chapters.values()) {
      if (!groups.has(chapter.subject)) groups.set(chapter.subject, []);
      const group = groups.get(chapter.subject);
      group.push(chapter);
      chapter.number = group.length;
    }
    return groups;
  }

  function openMaterial(material) {
    const video = material.kind === "video";
    if (!material.hasFile) return openViewer({ title: material.title, url: material.url, video });
    openViewer({
      title: material.title,
      load: async () => (await store.getDoc(store.doc(db, "materialFiles", material.id))).data()
    });
  }

  function section(title, items) {
    if (!items.length) return [];
    const list = make("ul", "materials");
    list.append(...items.map(([icon, text, onClick, link]) => {
      const item = make("li", "");
      if (link) {
        item.append(make("span", "material-icon", icon), link);
        item.className = "material";
        return item;
      }
      const button = press("material", onClick);
      button.append(make("span", "material-icon", icon), make("span", "", text));
      item.append(button);
      return item;
    }));
    return [make("h4", "", title), list];
  }

  function detail(chapter) {
    const back = press("chapter-back", () => {
      opened = false;
      render();
      $("chapter-list").querySelector('[aria-current="true"]')?.focus();
    });
    back.textContent = "← All chapters";
    const title = make("h3", "", chapter.name);
    title.tabIndex = -1;
    const done = completed.has(chapter.id);
    const dates = chapter.dates.length ? `Class dates: ${chapter.dates.map(showDate).join(", ")}` : "";
    const ofKind = (kind) => chapter.materials.filter((m) => m.kind === kind);
    const rows = (kind, icon) => ofKind(kind).map((m) => [icon, m.title, () => openMaterial(m)]);
    const papers = chapter.papers.map((lesson) => {
      const text = `Test paper (${showDate(lesson.date)})`;
      if (viewable(lesson.paperUrl)) return ["📝", text, () => openViewer({ title: `${chapter.name}: ${text}`, url: lesson.paperUrl })];
      // Other websites cannot be shown in the popup, so they open in a new tab.
      const link = paperLink(lesson.paperUrl);
      link.textContent = `${text} (opens in a new tab)`;
      return ["📝", text, null, link];
    });
    let empty = "";
    if (materialProblem) empty = `Videos and PDFs could not be loaded. ${materialProblem}`;
    else if (!enabled) empty = "Loading videos and PDFs…";
    else if (!chapter.materials.length) {
      empty = enabled.includes(chapter.subject) ? "No videos or PDFs for this chapter yet."
        : "Videos and PDFs appear when the academy enables this subject for you.";
    }
    return [back, make("p", "chapter-eyebrow", `${chapter.subject} · Chapter ${chapter.number}`), title,
      make("p", done ? "done" : "not-done", done ? "✔ Completed" : "Not completed yet"),
      ...(dates ? [make("p", "chapter-dates", dates)] : []),
      ...section("Videos", rows("video", "▶️")),
      ...section("PDFs and notes", rows("pdf", "📄")),
      ...section("Test papers", papers),
      ...(empty ? [make("p", "chapter-empty", empty)] : [])];
  }

  function render() {
    const query = $("search").value.trim().toLowerCase();
    const all = chaptersBySubject();
    const matches = (c) => [c.subject, c.name, ...c.dates.map(showDate), ...c.materials.map((m) => m.title)]
      .join(" ").toLowerCase().includes(query);
    const groups = new Map([...all].map(([name, list]) => [name, list.filter(matches)]));
    const names = [...groups.keys()].filter((name) => groups.get(name).length);
    // While searching, move to a tab with a match but remember the student's choice.
    const shown = names.includes(activeSubject) ? activeSubject : names[0];
    if (!query && shown) activeSubject = shown;

    $("subject-tabs").replaceChildren(...names.map((name) => {
      const tab = press("", () => {
        activeSubject = name;
        activeChapter = null;
        opened = false;
        render();
        $("subject-tabs").querySelector('[aria-pressed="true"]').focus();
      });
      tab.textContent = `${name} (${groups.get(name).length})`;
      tab.setAttribute("aria-pressed", name === shown);
      return tab;
    }));
    $("chapter-view").hidden = !shown;
    $("lesson-empty").hidden = !!shown;
    $("lesson-empty").textContent = query ? "No matching lessons."
      : lessonStatus || "No lessons have been added yet.";
    if (!shown) return;

    const list = groups.get(shown);
    const chapter = list.find((c) => c.id === activeChapter) || list[0];
    $("chapter-list").replaceChildren(...list.map((c) => {
      const button = press("", () => {
        activeSubject = shown;
        activeChapter = c.id;
        opened = true;
        render();
        // On a phone the list is now hidden, so move to the chapter's title.
        const picked = $("chapter-list").querySelector('[aria-current="true"]');
        if (picked.offsetParent) picked.focus();
        else {
          $("chapter-detail").querySelector("h3").focus();
          $("chapter-view").scrollIntoView({ block: "nearest" });
        }
      });
      const videos = c.materials.filter((m) => m.kind === "video").length;
      const files = c.materials.length - videos;
      const summary = [videos && count(videos, "video"), files && count(files, "PDF"),
        c.papers.length && count(c.papers.length, "test paper")].filter(Boolean).join(" · ");
      button.append(make("small", "", `Chapter ${c.number}`), make("strong", "", c.name));
      if (summary) button.append(make("span", "", summary));
      if (completed.has(c.id)) button.append(make("span", "done", "✔ Completed"));
      button.setAttribute("aria-current", c === chapter);
      const item = make("li", "");
      item.append(button);
      return item;
    }));
    $("chapter-split").classList.toggle("open", opened);
    $("chapter-detail").replaceChildren(...detail(chapter));
  }

  async function loadMaterials(uid, grade) {
    const access = await store.getDoc(store.doc(db, "access", uid));
    const subjects = access.exists() ? access.data().subjects : [];
    // One request per subject, asking only for what the rules allow this student to see.
    const results = await Promise.all(subjects.map((subject) => store.getDocs(store.query(
      store.collection(db, "materials"), store.where("grade", "==", grade), store.where("subject", "==", subject)))));
    materials = results.flatMap((result) => result.docs.map((d) => ({ id: d.id, ...d.data() })));
    enabled = subjects;
    render();
  }

  $("search").addEventListener("input", () => {
    opened = false;
    render();
  });

  return {
    // Resolves with the lessons, so chapter progress can be worked out.
    load(uid, grade) {
      loadMaterials(uid, grade).catch((err) => {
        materialProblem = friendlyError(err.code);
        render();
      });
      return store.getDocs(store.query(store.collection(db, "lessons"), store.where("grade", "==", grade)))
        .then((result) => {
          lessons = result.docs.map((d) => d.data());
          lessonStatus = "";
          render();
          return lessons;
        }, (err) => {
          lessonStatus = friendlyError(err.code);
          render();
          throw err;
        });
    },
    setCompleted(done) {
      completed = done;
      render();
    },
    showList() {
      opened = false;
      render();
    }
  };
}
