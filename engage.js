// Student extras: streak, badges, confetti, daily question, notices and the leaderboard.
import { db, store, GRADES } from "./auth.js";
import { PASS } from "./progress.js";

const $ = (id) => document.getElementById(id);
const make = (tag, text = "", cls = "") => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
// Dates follow Indian time, so a day changes at midnight in India.
const dayNumber = () => Math.floor((Date.now() + 19800000) / 86400000);
const dayText = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const dayOf = (text) => Math.floor(Date.parse(`${text}T00:00:00Z`) / 86400000);

export const BADGES = [
  { icon: "🌱", name: "First test", hint: "Take your first MCQ test", has: (s) => s.attempts >= 1 },
  { icon: "✅", name: "Test passed", hint: `Score ${PASS}% in a test`, has: (s) => s.passed >= 1 },
  { icon: "🏅", name: "Test master", hint: `Pass 5 tests`, has: (s) => s.passed >= 5 },
  { icon: "💯", name: "Perfect score", hint: "Score 100% in a test", has: (s) => s.best >= 100 },
  { icon: "📝", name: "Worksheet done", hint: "Complete a worksheet", has: (s) => s.sheets >= 1 },
  { icon: "📚", name: "Chapter finisher", hint: "Finish a chapter", has: (s) => s.chapters >= 1 },
  { icon: "🔥", name: "3-day streak", hint: "Visit 3 days in a row", has: (s) => s.best >= 3 || s.days >= 3 },
  { icon: "🚀", name: "7-day streak", hint: "Visit 7 days in a row", has: (s) => s.best >= 7 || s.days >= 7 }
];

// Shows a number counting up from what is on screen now.
function countTo(el, end) {
  const from = Number(el.textContent) || 0;
  if (from === end || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = end; return; }
  const start = performance.now();
  (function step(now) {
    const t = Math.min(1, (now - start) / 800);
    el.textContent = Math.round(from + (end - from) * t);
    if (t < 1) requestAnimationFrame(step);
  })(start);
}

export function toast(text) {
  const el = make("div", text, "toast");
  el.setAttribute("role", "status");
  document.body.append(el);
  setTimeout(() => el.remove(), 4300);
}

export function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = make("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  const colors = ["#0b6b52", "#5967d9", "#f2b01e", "#e0457b", "#1c7f86", "#8a2fa3"];
  const bits = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width, y: -20 - Math.random() * canvas.height * 0.4,
    vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4, size: 6 + Math.random() * 6,
    turn: Math.random() * 6, spin: (Math.random() - 0.5) * 0.3, color: colors[Math.floor(Math.random() * colors.length)]
  }));
  const end = Date.now() + 3200;
  (function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.turn += b.spin;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.turn);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx.restore();
    }
    if (Date.now() < end) requestAnimationFrame(frame); else canvas.remove();
  })();
}

export function setupEngage(uid, profile) {
  const stats = { attempts: 0, passed: 0, best: 0, sheets: 0, chapters: 0, days: 0, bestDays: 0 };
  const seen = new Set();
  let timer = null;
  let written = "";

  const points = () => stats.passed * 10 + stats.sheets * 5 + stats.chapters * 5 + stats.days;

  // A pop-up when a badge is won for the first time on this device.
  function announceNew(earned) {
    if (!["tests", "sheets", "chapters", "days"].every((k) => seen.has(k))) return;
    const key = `lakshyaBadges:${uid}`;
    let before = null;
    try { before = JSON.parse(localStorage.getItem(key)); } catch {}
    const now = BADGES.filter((_, i) => earned[i]).map((b) => b.name);
    if (before) {
      const fresh = now.filter((n) => !before.includes(n));
      if (fresh.length) { toast(`${BADGES.find((b) => b.name === fresh[0]).icon} New badge: ${fresh.join(", ")}!`); confetti(); }
    }
    try { localStorage.setItem(key, JSON.stringify(now)); } catch {}
  }

  function drawBadges() {
    const merged = { ...stats, best: Math.max(stats.best, 0) };
    // Streak badges use the streak numbers, test badges use the best test score.
    const earned = BADGES.map((b) => b.has({ ...merged, best: b.name.includes("streak") ? stats.bestDays : stats.best }));
    countTo($("streak-days"), stats.days);
    $("streak-text").textContent = stats.days === 1 ? "day streak" : "days in a row";
    countTo($("my-points"), points());
    announceNew(earned);
    $("badge-count").textContent = `${earned.filter(Boolean).length} of ${BADGES.length} badges`;
    $("badge-grid").replaceChildren(...BADGES.map((b, i) => {
      const item = make("li", "", earned[i] ? "badge on" : "badge");
      item.title = earned[i] ? b.name : `Locked: ${b.hint}`;
      item.append(make("span", earned[i] ? b.icon : "🔒", "badge-icon"), make("span", b.name, "badge-name"));
      return item;
    }));
  }

  // Saves the points for the leaderboard once every part has reported.
  function scheduleBoard() {
    if (!["tests", "sheets", "chapters", "days"].every((k) => seen.has(k))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const value = points();
      if (String(value) === written) return;
      written = String(value);
      store.setDoc(store.doc(db, "leaderboard", uid), {
        name: profile.studentName.trim().split(/\s+/)[0].slice(0, 30), grade: profile.grade,
        points: value, updatedAt: store.serverTimestamp()
      }).catch(() => { written = ""; });
    }, 1500);
  }

  document.addEventListener("student-stats", (event) => {
    const d = event.detail;
    if ("passed" in d) { seen.add("tests"); }
    if ("sheets" in d) seen.add("sheets");
    if ("chapters" in d) seen.add("chapters");
    Object.assign(stats, d);
    drawBadges();
    scheduleBoard();
  });
  document.addEventListener("student-celebrate", confetti);

  async function streak() {
    const ref = store.doc(db, "streaks", uid);
    const saved = await store.getDoc(ref);
    const old = saved.exists() ? saved.data() : null;
    const today = dayNumber();
    let days = 1;
    if (old) {
      const gap = today - dayOf(old.last);
      days = gap === 0 ? old.days : gap === 1 ? old.days + 1 : 1;
    }
    const best = Math.max(days, old?.best || 0);
    if (!old || old.last !== dayText(today)) await store.setDoc(ref, { days, best, last: dayText(today) });
    stats.days = days;
    stats.bestDays = best;
    seen.add("days");
    drawBadges();
    scheduleBoard();
  }

  async function notices() {
    const found = await store.getDocs(store.collection(db, "announcements"));
    const mine = found.docs.map((d) => d.data({ serverTimestamps: "estimate" }))
      .filter((n) => n.grade === "All students" || n.grade === profile.grade)
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)).slice(0, 4);
    $("notices").hidden = !mine.length;
    $("notice-list").replaceChildren(...mine.map((n) => {
      const li = make("li");
      const when = n.createdAt ? n.createdAt.toDate().toLocaleDateString("en-GB") : "";
      li.append(make("strong", n.title), make("span", when ? `  · ${when}` : "", "when"), make("p", n.text));
      return li;
    }));
  }

  async function daily() {
    const found = await store.getDocs(store.collection(db, "daily"));
    const items = found.docs.map((d) => d.data({ serverTimestamps: "estimate" }))
      .filter((q) => q.grade === "All students" || q.grade === profile.grade)
      .sort((a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0));
    $("daily-card").hidden = !items.length;
    if (!items.length) return;
    const q = items[dayNumber() % items.length];
    const key = `lakshyaDaily:${uid}:${dayNumber()}`;
    let picked = null;
    try { const v = localStorage.getItem(key); picked = v === null ? null : Number(v); } catch {}
    $("daily-question").textContent = q.question;
    const box = $("daily-options");
    const result = $("daily-result");
    const show = () => {
      [...box.children].forEach((b, i) => {
        b.disabled = picked !== null;
        b.classList.toggle("right", picked !== null && i === q.answer);
        b.classList.toggle("wrong", picked === i && i !== q.answer);
      });
      result.textContent = picked === null ? "" : picked === q.answer
        ? "🎉 Correct! Come back tomorrow for a new question."
        : `Not this time. The right answer is ${"ABCD"[q.answer]}) ${q.options[q.answer]}. Come back tomorrow!`;
    };
    box.replaceChildren(...q.options.map((text, i) => {
      const b = make("button", `${"ABCD"[i]}) ${text}`, "daily-option");
      b.type = "button";
      b.addEventListener("click", () => {
        picked = i;
        try { localStorage.setItem(key, String(i)); } catch {}
        show();
        if (i === q.answer) confetti();
      });
      return b;
    }));
    show();
  }

  async function board() {
    const body = $("board-rows");
    body.replaceChildren();
    body.insertRow().insertCell().textContent = "Loading…";
    const found = await store.getDocs(store.query(store.collection(db, "leaderboard"), store.where("grade", "==", profile.grade)));
    const top = found.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).slice(0, 10);
    $("board-grade").textContent = profile.grade;
    body.replaceChildren(...top.map((p, i) => {
      const row = make("tr", "", p.id === uid ? "me" : "");
      row.append(make("td", ["🥇", "🥈", "🥉"][i] || String(i + 1)), make("td", p.id === uid ? `${p.name} (you)` : p.name), make("td", String(p.points)));
      return row;
    }));
    if (!top.length) { const row = body.insertRow(); row.insertCell().textContent = "No scores yet. Be the first!"; }
  }

  drawBadges();
  const quiet = () => {};
  streak().catch(quiet);
  notices().catch(quiet);
  daily().catch(quiet);
  return { board };
}
