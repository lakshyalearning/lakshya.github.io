// Falling confetti. Used on the student page and the public home page.
const make = (tag) => document.createElement(tag);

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
