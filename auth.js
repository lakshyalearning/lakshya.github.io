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

// Returns { role: "admin" | "student" | "none", profile }
export async function getAccount(user) {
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
