// Home page effects: reveal on scroll, counters, tilt cards and button ripples.
import { confetti } from "./confetti.js";
import { sendEnquiry } from "./enquiry.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const targets = document.querySelectorAll(".cards article, .features > div, .section h2, .section .eyebrow, #schedule .slot, #schedule article, .hero-box");
if (!reduced && "IntersectionObserver" in window) {
  targets.forEach((el, i) => { el.classList.add("reveal"); el.style.setProperty("--d", `${(i % 4) * 90}ms`); });
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
  }), { threshold: 0.15 });
  targets.forEach((el) => seen.observe(el));
}

// Numbers count up when they come into view.
document.querySelectorAll("[data-count]").forEach((el) => {
  const end = Number(el.dataset.count);
  const run = () => {
    if (reduced) { el.textContent = end; return; }
    const start = performance.now();
    (function step(now) {
      const t = Math.min(1, (now - start) / 1400);
      el.textContent = Math.round(end * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step);
    })(start);
  };
  new IntersectionObserver((entries, obs) => entries.forEach((e) => { if (e.isIntersecting) { run(); obs.disconnect(); } }), { threshold: 0.6 }).observe(el);
});

// Cards lean toward the pointer.
if (!reduced && matchMedia("(hover: hover)").matches) {
  document.querySelectorAll(".cards article, .features > div").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(700px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  });
}

// A soft ripple where a button is pressed.
document.addEventListener("pointerdown", (e) => {
  const btn = e.target.closest(".btn");
  if (!btn || reduced) return;
  const r = btn.getBoundingClientRect();
  const dot = document.createElement("span");
  dot.className = "ripple";
  dot.style.left = `${e.clientX - r.left}px`;
  dot.style.top = `${e.clientY - r.top}px`;
  btn.append(dot);
  setTimeout(() => dot.remove(), 650);
});


// ---- Scroll bar and back-to-top button
const bar = document.getElementById("scroll-bar");
const top = document.getElementById("to-top");
const onScroll = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.width = `${max > 0 ? (scrollY / max) * 100 : 0}%`;
  top.hidden = scrollY < 700;
};
addEventListener("scroll", onScroll, { passive: true });
top.addEventListener("click", () => scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }));
onScroll();

// ---- Subject words that change in the top section
const rot = document.getElementById("rot");
if (rot && !reduced) {
  const words = ["Maths", "Science", "English", "Hindi", "Social Studies", "Computer Science"];
  let n = 0;
  setInterval(() => {
    rot.classList.add("out");
    setTimeout(() => { n = (n + 1) % words.length; rot.textContent = words[n]; rot.classList.remove("out"); }, 250);
  }, 2000);
}

// ---- Find your program
const programs = {
  "Grade 6": ["Strong foundations", "Build confidence early in every subject.", ["Maths, Science, English, Hindi, Social Studies, Computer Science", "Small batches and homework help", "Regular tests and progress tracking"]],
  "Grade 7": ["Strong foundations", "Build confidence early in every subject.", ["Maths, Science, English, Hindi, Social Studies, Computer Science", "Small batches and homework help", "Regular tests and progress tracking"]],
  "Grade 8": ["Strong foundations", "Build confidence early in every subject.", ["Maths, Science, English, Hindi, Social Studies, Computer Science", "Small batches and homework help", "Regular tests and progress tracking"]],
  "Grade 9": ["Foundation Program", "Build concepts in Mathematics and Science and develop disciplined study habits before higher-secondary coursework.", ["Concept-first teaching", "Regular assessments", "Individual attention"]],
  "Grade 10": ["Foundation Program", "Build concepts in Mathematics and Science and develop disciplined study habits before higher-secondary coursework.", ["Concept-first teaching", "Regular assessments", "Individual attention"]],
  "Grade 11": ["Board + Competitive", "Concept-focused preparation combining school curriculum, problem solving, revision and regular assessments.", ["School curriculum and problem solving", "Revision and regular assessments", "Small batches"]],
  "Grade 12": ["Board + Competitive", "Concept-focused preparation combining school curriculum, problem solving, revision and regular assessments.", ["School curriculum and problem solving", "Revision and regular assessments", "Small batches"]],
  "IIT-JEE": ["IIT-JEE preparation", "Specialised preparation built on strong concepts and analytical problem solving.", ["Competitive-exam focus", "Regular assessments", "Individual attention in small batches"]],
  "NEET": ["NEET preparation", "Specialised preparation built on strong concepts and consistent practice.", ["Competitive-exam focus", "Regular assessments", "Individual attention in small batches"]],
  "SAT": ["SAT preparation", "Specialised preparation to build skills and confidence for the SAT.", ["Exam-focused practice", "Regular assessments", "Individual attention in small batches"]]
};
const chips = document.getElementById("finder-chips");
if (chips) {
  const result = document.getElementById("finder-result");
  for (const name of Object.keys(programs)) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = name;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      chips.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
      const [title, text, points] = programs[name];
      document.getElementById("finder-title").textContent = `${name}: ${title}`;
      document.getElementById("finder-text").textContent = text;
      document.getElementById("finder-points").replaceChildren(...points.map((t) => Object.assign(document.createElement("li"), { textContent: `✔ ${t}` })));
      result.hidden = false;
      result.classList.remove("show"); void result.offsetWidth; result.classList.add("show");
      document.getElementById("finder-go").onclick = () => {
        const select = document.querySelector("#register select[name=grade]");
        if (select) select.value = name;
      };
    });
    chips.append(b);
  }
}

// ---- Quick question
const demo = [
  { q: "What is 15% of 200?", o: ["20", "30", "25", "35"], a: 1 },
  { q: "Which gas do plants take in for photosynthesis?", o: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], a: 2 },
  { q: "What is the next number: 2, 4, 8, 16, …?", o: ["24", "30", "32", "20"], a: 2 }
];
const dq = document.getElementById("demo-q");
if (dq) {
  let i = 0, score = 0;
  const box = document.getElementById("demo-options");
  const msg = document.getElementById("demo-msg");
  const next = document.getElementById("demo-next");
  const show = () => {
    const item = demo[i];
    document.getElementById("demo-count").textContent = `Question ${i + 1} of ${demo.length}`;
    dq.textContent = item.q;
    msg.textContent = "";
    next.hidden = true;
    box.replaceChildren(...item.o.map((text, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "demo-option";
      b.textContent = `${"ABCD"[k]}) ${text}`;
      b.addEventListener("click", () => {
        box.querySelectorAll("button").forEach((x, j) => {
          x.disabled = true;
          x.classList.toggle("right", j === item.a);
          x.classList.toggle("wrong", j === k && k !== item.a);
        });
        if (k === item.a) { score++; msg.textContent = "🎉 Correct!"; confetti(); } else msg.textContent = `Not quite. The answer is ${"ABCD"[item.a]}.`;
        next.hidden = false;
        next.textContent = i === demo.length - 1 ? "See my score" : "Next question →";
      });
      return b;
    }));
  };
  next.addEventListener("click", () => {
    if (i === demo.length - 1 && next.textContent === "See my score") {
      document.getElementById("demo-count").textContent = "Done!";
      dq.textContent = `You scored ${score} out of ${demo.length} ${score === demo.length ? "🏆" : "👏"}`;
      box.replaceChildren();
      msg.textContent = "Students get full MCQ tests, streaks and badges after they register.";
      next.textContent = "Try again";
      next.dataset.again = "1";
      return;
    }
    if (next.dataset.again) { i = 0; score = 0; delete next.dataset.again; show(); return; }
    i++;
    show();
  });
  show();
}


// ---- Demo class booking
const demoForm = document.getElementById("demo-form");
if (demoForm) {
  const date = document.getElementById("d-date");
  const tomorrow = new Date(Date.now() + 86400000 + 19800000).toISOString().slice(0, 10);
  date.min = tomorrow;
  const summary = document.getElementById("d-summary");
  const update = () => {
    const slot = demoForm.querySelector("input[name=demo_session]:checked")?.value || "";
    const when = date.value ? new Date(`${date.value}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "";
    summary.textContent = when && slot ? `📅 ${when}, ${slot}` : "";
  };
  demoForm.addEventListener("input", update);
  update();
  demoForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = demoForm.querySelector("button[type=submit]");
    button.disabled = true;
    summary.textContent = "Sending…";
    try {
      const slot = demoForm.querySelector("input[name=demo_session]:checked")?.value;
      await sendEnquiry("demo", {
        name: demoForm.parent_name.value, student: demoForm.student_name.value, grade: demoForm.grade.value,
        phone: demoForm.phone.value, date: date.value, session: slot
      });
      demoForm.reset();
      summary.textContent = "✅ Request sent! The academy will confirm your demo class by phone.";
      confetti();
    } catch {
      summary.textContent = "Sorry, the request could not be sent. Please check your internet and try again.";
    }
    button.disabled = false;
  });
}


// ---- Interest (registration) form
const interest = document.getElementById("interest-form");
if (interest) {
  interest.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("interest-status");
    const button = interest.querySelector("button[type=submit]");
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      await sendEnquiry("register", {
        name: interest.parent_name.value, student: interest.student_name.value, grade: interest.grade.value,
        subjects: interest.subjects.value, phone: interest.phone.value, email: interest.email.value, details: interest.message.value
      });
      interest.reset();
      status.textContent = "✅ Thank you! Your details were sent. The academy will contact you soon.";
      confetti();
    } catch {
      status.textContent = "Sorry, it could not be sent. Please check your internet and try again.";
    }
    button.disabled = false;
  });
}
