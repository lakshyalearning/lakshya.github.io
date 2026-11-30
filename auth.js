// Shared Firebase setup used by the login, register, student and admin pages.
// These values are meant to be public. Access to data is controlled by Firestore rules.
const firebaseConfig = {
  apiKey: "AIzaSyCXlOVRQvBe_bea7aNZUaufJ-oi-puyaTM",
  authDomain: "lakshya-d713f.firebaseapp.com",
  projectId: "lakshya-d713f",
  appId: "1:114508791216:web:72ec1be3a0eb3fbdc96a75"
};

const SDK = "https://www.gstatic.com/firebasejs/13.4.0";
const [{ initializeApp }, authSdk, dbSdk] = await Promise.all([
  import(`${SDK}/firebase-app.js`),
  import(`${SDK}/firebase-auth.js`),
  import(`${SDK}/firebase-firestore.js`)
]);

const app = initializeApp(firebaseConfig);
export const fb = authSdk;
export const store = dbSdk;
export const auth = fb.getAuth(app);
export const db = store.getFirestore(app);

// Remembers this person's own page, so the public menu can show "My Home" (see nav.js).
function rememberHome(page) {
  try {
    if (page) localStorage.setItem("lakshyaHome", page);
    else localStorage.removeItem("lakshyaHome");
  } catch {}
}
fb.onAuthStateChanged(auth, (user) => { if (!user) rememberHome(null); });

// Returns { role: "admin" | "student" | "none", profile }
export async function getAccount(user) {
  const found = await findAccount(user);
  rememberHome(found.role === "none" ? null : homeFor[found.role]);
  return found;
}

async function findAccount(user) {
  const admin = await store.getDoc(store.doc(db, "admins", user.uid));
  if (admin.exists()) return { role: "admin", profile: null };
  const student = await store.getDoc(store.doc(db, "students", user.uid));
  if (student.exists()) return { role: "student", profile: student.data() };
  return { role: "none", profile: null };
}

export const homeFor = { admin: "admin.html", student: "student.html", none: "register.html" };

// Email address that receives the alerts (the same one the interest form uses).
const ALERT_EMAIL = "connect.sristi@gmail.com";

// Remembers, for this browser tab only, that this visit has already sent an alert.
export function visitAlerted() {
  try { return sessionStorage.getItem("visitAlerted") === "yes"; } catch { return false; }
}

// Emails the admin through FormSubmit. A failure never blocks the student.
export function notifyAdmin(subject, details) {
  try { sessionStorage.setItem("visitAlerted", "yes"); } catch {}
  const body = new URLSearchParams({
    _subject: `Lakshya: ${subject}`,
    _template: "table",
    _captcha: "false",
    ...details,
    time: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"
  });
  // keepalive lets the request finish even though the page changes right away.
  fetch(`https://formsubmit.co/ajax/${ALERT_EMAIL}`, {
    method: "POST", headers: { Accept: "application/json" }, body, keepalive: true
  }).catch(() => {});
}

export const GRADES = ["Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "IIT-JEE", "NEET", "SAT"];

// Uploads are saved inside the database, so each file must stay small.
export const FILE_TYPES = { "image/jpeg": "jpg", "application/pdf": "pdf" };

// Turns a stored upload back into a file the browser can download.
export function fileLink(record) {
  const type = Object.hasOwn(FILE_TYPES, record.type) ? record.type : "application/octet-stream";
  const link = document.createElement("a");
  link.textContent = "Download";
  link.href = "#";
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const bytes = Uint8Array.from(atob(record.data), (c) => c.charCodeAt(0));
    const temp = document.createElement("a");
    temp.href = URL.createObjectURL(new Blob([bytes], { type }));
    temp.download = record.fileName;
    temp.click();
    setTimeout(() => URL.revokeObjectURL(temp.href), 10000);
  });
  return link;
}

// Only ever link to secure web addresses.
export function paperLink(url) {
  if (!/^https:\/\//i.test(url || "")) return "—";
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Open test paper";
  return link;
}

export function fillTable(body, rows, emptyText) {
  body.replaceChildren(...rows.map((cells) => {
    const row = document.createElement("tr");
    // append() treats text as text, so nothing typed by a user runs as code.
    cells.forEach((value) => { row.insertCell().append(value ?? ""); });
    return row;
  }));
  if (!rows.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = body.closest("table").tHead.rows[0].cells.length;
    cell.textContent = emptyText;
  }
}

// "2026-11-27" becomes "27 Nov 2026".
export function showDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function showMessage(text, isError = false) {
  const box = document.getElementById("message");
  box.textContent = text;
  box.classList.toggle("error", isError);
  box.hidden = !text;
}

export function friendlyError(code) {
  const messages = {
    "auth/invalid-credential": "Wrong email or password.",
    "auth/user-not-found": "Wrong email or password.",
    "auth/wrong-password": "Wrong email or password.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/email-already-in-use": "This email already has an account. Please log in.",
    "auth/weak-password": "Please choose a longer password.",
    "auth/password-does-not-meet-requirements": "Please choose a stronger password.",
    "auth/user-disabled": "This account is disabled. Please contact the academy.",
    "auth/admin-restricted-operation": "New registrations are closed. Please contact the academy.",
    "auth/operation-not-allowed": "Registration is not available. Please contact the academy.",
    "auth/too-many-requests": "Too many attempts. Please wait a while and try again.",
    "auth/network-request-failed": "Network problem. Check your internet connection.",
    "permission-denied": "Access was refused. Please contact the academy.",
    "unavailable": "Network problem. Check your internet connection."
  };
  return messages[code] || "Something went wrong. Please try again.";
}
