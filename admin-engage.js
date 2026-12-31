// Admin: notices for students and the daily question.
import { db, store, friendlyError, GRADES, fillTable } from "./auth.js";
import { button } from "./student-tests.js";

const $ = (id) => document.getElementById(id);
const say = (id, text) => { $(id).textContent = text; };
const ALL = "All students";

export function setupAdminEngage() {
  for (const id of ["notice-grade", "daily-grade"]) $(id).append(...[ALL, ...GRADES].map((g) => new Option(g)));

  const guard = (status, action) => async (...args) => {
    try { await action(...args); } catch (err) { say(status, typeof err.code === "string" ? friendlyError(err.code) : err.message); }
  };
  const read = async (name) => (await store.getDocs(store.collection(db, name))).docs
    .map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))
    .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  const date = (x) => (x.createdAt ? x.createdAt.toDate().toLocaleDateString("en-GB") : "");

  const loadNotices = guard("notice-status", async () => {
    const items = await read("announcements");
    fillTable($("notice-rows"), items.map((n) => [date(n), n.grade, n.title, n.text, button("Delete", guard("notice-status", async () => {
      if (!confirm(`Delete the notice "${n.title}"?`)) return;
      await store.deleteDoc(store.doc(db, "announcements", n.id));
      await loadNotices();
    }))]), "No notices yet.");
  });

  const loadDaily = guard("daily-status", async () => {
    const items = await read("daily");
    fillTable($("daily-rows"), items.map((q) => [q.grade, q.question,
      `${"ABCD"[q.answer]}) ${q.options[q.answer]}`, button("Delete", guard("daily-status", async () => {
        if (!confirm("Delete this daily question?")) return;
        await store.deleteDoc(store.doc(db, "daily", q.id));
        await loadDaily();
      }))]), "No daily questions yet.");
  });

  $("notice-form").addEventListener("submit", guard("notice-status", async (event) => {
    event.preventDefault();
    const title = $("notice-title").value.trim();
    const text = $("notice-text").value.trim();
    if (!title || !text) return say("notice-status", "Please enter a title and the message.");
    await store.addDoc(store.collection(db, "announcements"),
      { grade: $("notice-grade").value, title, text, createdAt: store.serverTimestamp() });
    $("notice-form").reset();
    say("notice-status", "Notice posted. Students will see it on their home page.");
    await loadNotices();
  }));

  $("daily-form").addEventListener("submit", guard("daily-status", async (event) => {
    event.preventDefault();
    const question = $("daily-q").value.trim();
    const options = [...document.querySelectorAll(".daily-opt")].map((i) => i.value.trim());
    if (!question || options.some((o) => !o)) return say("daily-status", "Please fill the question and all 4 options.");
    await store.addDoc(store.collection(db, "daily"), {
      grade: $("daily-grade").value, question, options, answer: Number($("daily-answer").value),
      createdAt: store.serverTimestamp()
    });
    $("daily-form").reset();
    say("daily-status", "Question added. Students get one question per day, in turn.");
    await loadDaily();
  }));

  const loadEnquiries = guard("enquiry-status", async () => {
    const items = await read("enquiries");
    const kind = { demo: "Demo class", message: "Chat message", register: "Interest form" };
    fillTable($("enquiry-rows"), items.map((q) => [
      q.createdAt ? q.createdAt.toDate().toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "",
      kind[q.type] || q.type, q.name, q.student || "", q.grade || "", q.phone,
      [q.date && `Date: ${q.date}`, q.session, q.subjects && `Subjects: ${q.subjects}`, q.email, q.details].filter(Boolean).join(" · "),
      button("Delete", guard("enquiry-status", async () => {
        if (!confirm(`Delete the enquiry from ${q.name}?`)) return;
        await store.deleteDoc(store.doc(db, "enquiries", q.id));
        await loadEnquiries();
      }))]), "No enquiries yet.");
  });

  return () => { loadNotices(); loadDaily(); loadEnquiries(); };
}
