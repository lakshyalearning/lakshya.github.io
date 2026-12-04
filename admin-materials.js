// Admin "Videos & PDFs" tab: study material for each chapter.
import { db, store, friendlyError, GRADES, fillTable, showDate } from "./auth.js";
import { SUBJECTS } from "./tests.js";
import { addFilters } from "./filters.js";
import { chapterKey } from "./progress.js";
import { prepareUpload } from "./files.js";
import { addLogo } from "./stamp.js";
import { button } from "./student-tests.js";
import { openViewer, viewable } from "./viewer.js";

const $ = (id) => document.getElementById(id);
const NEW = "new";
const say = (text) => { $("material-status").textContent = text; };
const problem = (err) => say(typeof err.code === "string" ? friendlyError(err.code) : err.message);
const today = () => {
  const now = new Date();
  const two = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};
const list = async (name) => (await store.getDocs(store.collection(db, name))).docs.map((d) => ({ id: d.id, ...d.data() }));

export function setupAdminMaterials() {
  let lessons = [];
  let materials = [];

  addFilters($("material-rows"), { grade: 0, subject: 1, search: true });

  // The chapters already known for the chosen grade and subject.
  function chapters() {
    const grade = $("material-grade").value;
    const subject = $("material-subject").value;
    const found = new Map();
    for (const entry of [...lessons].sort((a, b) => a.date.localeCompare(b.date)).concat(materials)) {
      if (entry.grade !== grade) continue;
      const key = chapterKey(entry.subject, entry.chapter);
      if (key.startsWith(`${subject}|`) && !found.has(key)) found.set(key, entry.chapter);
    }
    return found;
  }

  // Shows only the boxes that fit the current choices.
  function showFields() {
    const isNew = $("material-chapter").value === NEW;
    const pdf = $("material-kind").value === "pdf";
    $("material-new-row").hidden = !isNew;
    $("material-new").required = isNew;
    $("material-file-row").hidden = !pdf;
    $("material-logo-row").hidden = !pdf;
    $("material-url").placeholder = pdf ? "https://drive.google.com/file/d/…" : "https://www.youtube.com/watch?v=…";
    $("material-help").textContent = pdf
      ? "Paste a Google Drive, Google Docs or .pdf link, OR choose a PDF or photo (up to 700 KB)."
      : "Paste a YouTube, Vimeo, Google Drive or .mp4 link. Video files cannot be uploaded here.";
  }

  function fillChapters() {
    const chosen = $("material-chapter").value;
    const found = chapters();
    const ready = $("material-grade").value && $("material-subject").value;
    $("material-chapter").replaceChildren(
      new Option(ready ? "Select a chapter" : "Select grade and subject first", ""),
      ...[...found].map(([key, name]) => new Option(name, key)),
      ...(ready ? [new Option("+ New chapter", NEW)] : []));
    $("material-chapter").value = chosen === NEW || found.has(chosen) ? chosen : "";
    if (!ready) $("material-chapter").value = "";
    showFields();
  }

  function draw() {
    const order = (a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade)
      || SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject)
      || a.chapter.localeCompare(b.chapter) || a.title.localeCompare(b.title);
    fillTable($("material-rows"), [...materials].sort(order).map((m) => {
      const actions = document.createElement("span");
      actions.className = "row-actions";
      actions.append(
        button("Open", () => openViewer(m.hasFile
          ? { title: m.title, load: async () => (await store.getDoc(store.doc(db, "materialFiles", m.id))).data() }
          : { title: m.title, url: m.url, video: m.kind === "video" })),
        button("Delete", async () => {
          if (!confirm(`Delete "${m.title}" from ${m.chapter} (${m.grade})?`)) return;
          try {
            if (m.hasFile) await store.deleteDoc(store.doc(db, "materialFiles", m.id));
            await store.deleteDoc(store.doc(db, "materials", m.id));
            say("Deleted.");
            await load();
          } catch (err) {
            problem(err);
          }
        }));
      return [m.grade, m.subject, m.chapter, m.kind === "video" ? "Video" : "PDF", m.title, actions];
    }), "No videos or PDFs yet.");
  }

  async function load() {
    [lessons, materials] = await Promise.all([list("lessons"), list("materials")]);
    fillChapters();
    draw();
  }

  async function add() {
    const grade = $("material-grade").value;
    const subject = $("material-subject").value;
    const choice = $("material-chapter").value;
    const kind = $("material-kind").value;
    const title = $("material-title").value.trim();
    const url = $("material-url").value.trim();
    const chosen = kind === "pdf" ? $("material-file").files[0] : null;
    const known = chapters();
    const typed = $("material-new").value.trim().replace(/\s+/g, " ");
    // A "new" chapter that already exists is added to the existing one.
    const key = choice === NEW ? chapterKey(subject, typed) : choice;
    const chapter = known.get(key) || (choice === NEW ? typed : "");
    if (!grade || !subject || !chapter) throw new Error("Please choose the grade, subject and chapter.");
    if (!title) throw new Error("Please enter a title.");
    if (kind === "video" && !viewable(url)?.types.includes("video")) {
      throw new Error("Please paste a YouTube, Vimeo, Google Drive or .mp4 video link (starting with https://).");
    }
    if (kind === "pdf") {
      if (!url === !chosen) throw new Error("Please paste a PDF link OR choose a file (one of the two).");
      if (url && !viewable(url)?.types.includes("pdf")) {
        throw new Error("Please paste a Google Drive, Google Docs or .pdf link (starting with https://).");
      }
    }
    say("Saving…");
    const file = chosen ? await prepareUpload($("material-logo").checked ? await addLogo(chosen) : chosen) : null;
    const material = store.doc(store.collection(db, "materials"));
    const batch = store.writeBatch(db);
    batch.set(material, { grade, subject, chapter, kind, title, url: file ? "" : url, hasFile: !!file,
      createdAt: store.serverTimestamp() });
    if (file) batch.set(store.doc(db, "materialFiles", material.id), file);
    // A new chapter also goes into the lesson plan, dated today.
    const isNewChapter = !known.has(key);
    if (isNewChapter) {
      batch.set(store.doc(store.collection(db, "lessons")), { grade, subject, chapter,
        date: today(), paperUrl: "", createdAt: store.serverTimestamp() });
    }
    await batch.commit();
    $("material-title").value = "";
    $("material-url").value = "";
    $("material-file").value = "";
    $("material-new").value = "";
    await load();
    $("material-chapter").value = key;
    showFields();
    if (isNewChapter) document.dispatchEvent(new Event("lessons-changed"));
    say(`Added to "${chapter}". ${grade} students who have ${subject} ticked in Subject access can see it.`);
  }

  $("material-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("material-button").disabled = true;
    try {
      await add();
    } catch (err) {
      problem(err);
    } finally {
      $("material-button").disabled = false;
    }
  });
  for (const id of ["material-grade", "material-subject"]) $(id).addEventListener("change", fillChapters);
  for (const id of ["material-chapter", "material-kind"]) $(id).addEventListener("change", showFields);
  // Opening the tab picks up lessons added or deleted since last time.
  document.querySelector('[data-tab="materials"]').addEventListener("click", () => load().catch(problem));
  showFields();

  return () => load().catch(problem);
}
