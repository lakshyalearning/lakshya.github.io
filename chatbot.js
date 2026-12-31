// A simple helper chat on the public home page. It answers common questions from the
// information on this site and points everything else to the registration form. No data leaves the page.
const REGISTER = { label: "Register interest", href: "#register" };
const MESSAGE = { label: "Leave a message ✉️", run: "message" };
const INBOX = "https://formsubmit.co/ajax/connect.sristi@gmail.com";

const topics = [
  { key: "hello", words: ["hi", "hello", "hey", "namaste", "good morning", "good evening"], text: "Hello! 👋 I am the Lakshya helper. Ask me about classes, timings, demo classes or the Student Zone." },
  { key: "grades", words: ["grade", "class", "classes", "standard", "which", "jee", "neet", "sat", "program", "course", "courses", "offer"], text: "We teach Grade 6 to 12, plus IIT-JEE, NEET and SAT. Grade 6–8 build strong foundations, Grade 9–10 is the Foundation Program, Grade 11–12 is Board + Competitive.", actions: [{ label: "Find my program", href: "#play" }] },
  { key: "subjects", words: ["subject", "subjects", "maths", "math", "science", "english", "hindi", "social", "computer", "physics", "chemistry", "biology"], text: "Subjects: Maths, Science, English, Hindi, Social Studies and Computer Science." },
  { key: "timing", words: ["time", "timing", "timings", "schedule", "session", "when", "hours", "slot"], text: "We run three sessions a day: 4:00–5:15 PM (Grade 9–10), 5:30–6:45 PM (Grade 11–12) and 7:00–8:30 PM (IIT-JEE / NEET / SAT). Timings adapt to demand, so register interest and we will share the timings for your grade.", actions: [REGISTER, MESSAGE] },
  { key: "demo", words: ["demo", "trial", "try", "free", "sample"], text: "Yes, your child can try a class! Pick a date and session in the demo form and we will confirm by phone.", actions: [{ label: "Book a demo class", href: "#demo" }] },
  { key: "fees", words: ["fee", "fees", "cost", "price", "charges", "payment", "how much"], text: "Fee and batch details are shared by the academy after you register interest or book a demo.", actions: [MESSAGE, REGISTER, { label: "Book a demo class", href: "#demo" }] },
  { key: "batch", words: ["batch", "batches", "size", "strength", "students per"], text: "We keep batches small so every student gets individual attention, with regular tests and progress tracking." },
  { key: "register", words: ["register", "admission", "admissions", "join", "enrol", "enroll", "sign up", "signup"], text: "You can register interest using the form at the bottom of this page. Students who join also get a Student Zone login.", actions: [{ label: "Register interest", href: "#register" }] },
  { key: "zone", words: ["login", "log in", "student zone", "mcq", "test", "tests", "video", "videos", "pdf", "worksheet", "badge", "leaderboard", "streak", "portal"], text: "In the Student Zone, students watch chapter videos and PDFs, take MCQ tests with a timer, do worksheets, track progress, earn badges and see their grade's leaderboard.", actions: [{ label: "Go to login", href: "login.html" }] },
  { key: "where", words: ["where", "location", "address", "hyderabad", "place", "map", "directions"], text: "We are in Hyderabad. Please register interest and the academy will share the address and directions.", actions: [REGISTER, MESSAGE] },
  { key: "contact", words: ["contact", "phone", "call", "number", "whatsapp", "talk", "speak", "email"], text: "You can leave a message here and the academy will contact you, or register interest using the form.", actions: [MESSAGE, REGISTER] },
  { key: "privacy", words: ["privacy", "safe", "data", "information", "secure"], text: "Your details are used only to respond to your enquiry. See our Privacy Statement at the bottom of the page.", actions: [{ label: "Privacy Statement", href: "#privacy" }] },
  { key: "thanks", words: ["thanks", "thank", "thx", "ok thanks", "great"], text: "You are welcome! 😊 Anything else I can help with?" }
];

const quick = ["Class timings", "Book a demo", "Fees", "Student Zone", "Contact"];

function answer(input) {
  const text = ` ${input.toLowerCase().replace(/[^a-z0-9\s-]/g, " ")} `;
  let best = null, top = 0;
  for (const t of topics) {
    let score = 0;
    for (const w of t.words) if (text.includes(` ${w} `) || (w.length > 4 && text.includes(w))) score += w.includes(" ") ? 2 : 1;
    if (score > top) { top = score; best = t; }
  }
  if (best) return best;
  return { text: "I am not sure about that one. 🤔 Please register interest and our team will contact you with the answer.", actions: [MESSAGE, REGISTER] };
}

const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };

const bubble = el("button", "bot-bubble");
bubble.type = "button";
bubble.setAttribute("aria-label", "Open chat helper");
bubble.append(el("span", "", "💬"), el("small", "", "Ask us"));

const panel = el("section", "bot-panel");
panel.hidden = true;
panel.setAttribute("aria-label", "Chat helper");
const head = el("header", "bot-head");
head.append(el("div", "", "🎓 Lakshya Helper"), el("small", "", "Usually answers instantly"));
const close = el("button", "bot-close", "×");
close.type = "button";
close.setAttribute("aria-label", "Close chat");
head.append(close);
const log = el("div", "bot-log");
log.setAttribute("role", "log");
log.setAttribute("aria-live", "polite");
const chips = el("div", "bot-chips");
const form = el("form", "bot-form");
const input = el("input");
input.type = "text";
input.maxLength = 200;
input.placeholder = "Type your question…";
input.setAttribute("aria-label", "Your question");
const send = el("button", "", "Send");
send.type = "submit";
form.append(input, send);
panel.append(head, log, chips, form);
document.body.append(bubble, panel);

function say(text, who, actions = []) {
  const msg = el("div", `bot-msg ${who}`);
  msg.append(el("p", "", text));
  if (actions.length) {
    const row = el("div", "bot-actions");
    for (const a of actions) {
      if (a.run === "message") {
        const b = el("button", "bot-action", a.label);
        b.type = "button";
        b.addEventListener("click", () => { b.disabled = true; messageForm(); });
        row.append(b);
        continue;
      }
      const link = el("a", "bot-action", a.label);
      link.href = a.href;
      if (a.href.startsWith("http")) { link.target = "_blank"; link.rel = "noopener"; }
      else link.addEventListener("click", () => { panel.hidden = true; bubble.hidden = false; });
      row.append(link);
    }
    msg.append(row);
  }
  log.append(msg);
  log.scrollTop = log.scrollHeight;
}

// A short form inside the chat. The message is emailed to the academy; visitors never see any phone number.
function messageForm() {
  const msg = el("div", "bot-msg bot");
  msg.append(el("p", "", "Please leave your details and question. The academy will contact you."));
  const f = el("form", "bot-mform");
  const field = (tag, name, ph, type) => {
    const x = el(tag);
    x.name = name; x.placeholder = ph; x.setAttribute("aria-label", ph);
    if (type) x.type = type;
    x.maxLength = tag === "textarea" ? 500 : 80;
    return x;
  };
  const name = field("input", "name", "Your name", "text");
  const phone = field("input", "phone", "Your phone number", "tel");
  const text = field("textarea", "message", "Your question");
  text.rows = 3;
  const honey = field("input", "_honey", "", "text");
  honey.tabIndex = -1; honey.autocomplete = "off"; honey.className = "bot-honey";
  const go = el("button", "bot-send", "Send message");
  go.type = "submit";
  const note = el("small", "", "");
  note.setAttribute("role", "status");
  f.append(name, phone, text, honey, go, note);
  msg.append(f);
  log.append(msg);
  log.scrollTop = log.scrollHeight;
  name.focus();
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (honey.value) return;
    if (!name.value.trim() || phone.value.replace(/\D/g, "").length < 10 || !text.value.trim()) {
      note.textContent = "Please enter your name, a 10-digit phone number and your question.";
      return;
    }
    go.disabled = true;
    note.textContent = "Sending…";
    try {
      const res = await fetch(INBOX, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ _subject: "New message from the website chat", name: name.value.trim(), phone: phone.value.trim(), message: text.value.trim(), _template: "table", _captcha: "false" })
      });
      if (!res.ok) throw new Error("failed");
      f.remove();
      msg.append(el("p", "", "Thank you! ✅ We received your message and will contact you soon."));
    } catch {
      go.disabled = false;
      note.textContent = "Sorry, it could not be sent. Please use the registration form instead.";
    }
    log.scrollTop = log.scrollHeight;
  });
}

function ask(text) {
  const clean = text.trim();
  if (!clean) return;
  say(clean, "me");
  const typing = el("div", "bot-msg bot typing");
  typing.append(el("p", "", "• • •"));
  log.append(typing);
  log.scrollTop = log.scrollHeight;
  setTimeout(() => {
    typing.remove();
    const r = answer(clean);
    say(r.text, "bot", r.actions);
  }, 500);
}

for (const q of quick) {
  const b = el("button", "bot-chip", q);
  b.type = "button";
  b.addEventListener("click", () => ask(q));
  chips.append(b);
}
form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); input.value = ""; });

let greeted = false;
const open = () => {
  panel.hidden = false;
  bubble.hidden = true;
  if (!greeted) { greeted = true; say("Hi! 👋 I am the Lakshya helper. What would you like to know?", "bot"); }
  input.focus();
};
bubble.addEventListener("click", open);
close.addEventListener("click", () => { panel.hidden = true; bubble.hidden = false; bubble.focus(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) close.click(); });
// A small nudge after a few seconds, once per visit.
try {
  if (!sessionStorage.getItem("botNudged")) {
    setTimeout(() => { if (panel.hidden) bubble.classList.add("nudge"); sessionStorage.setItem("botNudged", "1"); }, 6000);
  }
} catch {}
