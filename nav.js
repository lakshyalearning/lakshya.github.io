// Keeps the public menu in step with login: while someone is logged in on this
// device, "Login" becomes "My Home" and opens that person's own page.
const PAGES = ["student.html", "admin.html"];

function sync() {
  const link = document.querySelector("[data-account]");
  if (!link) return;
  let home = null;
  try { home = localStorage.getItem("lakshyaHome"); } catch {}
  const known = PAGES.includes(home);
  link.textContent = known ? "My Home" : "Login";
  link.setAttribute("href", known ? home : "login.html");
}

sync();
// Also update after the Back button, or after logging in or out in another tab.
addEventListener("pageshow", sync);
addEventListener("storage", sync);
