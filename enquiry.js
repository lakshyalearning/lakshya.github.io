// Saves a visitor's enquiry (demo request, chat message or interest form) in Firestore, where the
// admin reads it. An email copy is also tried, but it is optional: some networks block that service.
const INBOX = "https://formsubmit.co/ajax/connect.sristi@gmail.com";

export async function sendEnquiry(type, fields) {
  const { db, store } = await import("./auth.js");
  const data = { type };
  for (const [key, value] of Object.entries(fields)) {
    const text = String(value ?? "").trim();
    if (text) data[key] = text.slice(0, 600);
  }
  await store.addDoc(store.collection(db, "enquiries"), { ...data, createdAt: store.serverTimestamp() });
  try {
    fetch(INBOX, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ _subject: `New ${type} enquiry - Lakshya Learning Academy`, _template: "table", _captcha: "false", ...data })
    }).catch(() => {});
  } catch {}
}
