// Keeps the public menu in step with login: while someone is logged in on this
// device, "Login" becomes "My Home" and the other menus are hidden.
const PAGES = ["student.html", "admin.html"];

function sync() {
  const link = document.querySelector("[data-account]");
  if (!link) return;
  let home = null;
  try { home = localStorage.getItem("lakshyaHome"); } catch {}
  const known = PAGES.includes(home);
  link.textContent = known ? "My Home" : "Login";
  link.setAttribute("href", known ? home : "login.html");
  // Items marked data-guest are only for visitors who are not logged in.
  document.documentElement.classList.toggle("signed-in", known);
}

sync();
// Also update after the Back button, or after logging in or out in another tab.
addEventListener("pageshow", sync);
addEventListener("storage", sync);
