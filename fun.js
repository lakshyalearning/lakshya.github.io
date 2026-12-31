// Home page effects: reveal on scroll, counters, tilt cards and button ripples.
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
