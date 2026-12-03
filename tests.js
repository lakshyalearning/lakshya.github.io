// Subjects and the question format.
export const SUBJECTS = ["Maths", "English", "Hindi", "Science", "Social Studies", "Computer Science"];
export const LETTERS = ["A", "B", "C", "D"];

// Reads questions typed as:  question, then A) B) C) D), then "Answer: B".
// A blank line separates one question from the next.
export function parseQuestions(text, limit = 50, allowBlank = false) {
  // A question ends at its "Answer:" line, so blank lines between questions are optional.
  const blocks = [];
  let current = [];
  for (const line of text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    current.push(line);
    if (/^Answer\s*[:=-]/i.test(line)) { blocks.push(current.join("\n")); current = []; }
  }
  if (current.length) blocks.push(current.join("\n"));
  if (!blocks.length) throw new Error("Please type at least one question.");
  if (blocks.length > limit) throw new Error(`You can add up to ${limit} questions at a time. This has ${blocks.length}.`);
  const questions = [], answers = [];
  blocks.forEach((block, index) => {
    const fail = (why) => { throw new Error(`Question ${index + 1}: ${why}`); };
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length !== 6) fail("it needs 6 lines: the question, options A, B, C, D, and the Answer line.");
    const q = lines[0].replace(/^(Q\s*)?\d+\s*[.):]\s+/i, "");
    const options = LETTERS.map((letter, i) => {
      const match = lines[i + 1].match(new RegExp(`^${letter}\\s*[.):]\\s*(.+)$`, "i"));
      if (!match) fail(`line ${i + 2} must start with "${letter})".`);
      return match[1];
    });
    // A blank "Answer:" is allowed while checking, so the teacher can pick it on the review screen.
    const blank = allowBlank && /^Answer\s*[:=-]?\s*$/i.test(lines[5]);
    const answer = blank ? [null, ""] : lines[5].match(/^Answer\s*[:=-]\s*([A-D])\s*$/i);
    if (!answer) fail('the last line must look like "Answer: B".');
    if (q.length > 500 || options.some((o) => o.length > 200)) fail("the text is too long.");
    questions.push({ q, options });
    answers.push(blank ? -1 : LETTERS.indexOf(answer[1].toUpperCase()));
  });
  return { questions, answers };
}

// Turns lines read from a PDF or Word file into the typed format above. Handles numbered or
// unnumbered questions, wrapped lines, options on one line, and "Answer: B" lines.
export function linesToText(lines) {
  const done = [];
  let cur = null;
  const finish = () => { if (cur && (cur.options.length || cur.answer)) done.push(cur); cur = null; };
  const fresh = (q) => ({ q, options: [], answer: "" });
  const number = /^(Q\s*)?\d+\s*[.):]\s+/i;
  const answerAtEnd = /^(.*?\S)\s+(?:correct\s+)?ans(?:wer)?\s*[:=]\s*\(?([A-D])\)?\s*$/i;
  const key = {};
  let inKey = false;
  // Bullet marks in front of lines (• (A) 2) are ignored.
  const plain = (l) => l.replace(/\\\(|\\\)/g, "").replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\times/g, "×").replace(/\\cdot/g, "·");
  const all = lines.map((l) => plain(l).replace(/\s+/g, " ").trim().replace(/^[•·●○▪■◦*–—-]\s*/, "")).filter(Boolean);
  const queue = [];
  for (const raw of all) {
    const tail = raw.match(answerAtEnd);
    if (tail && /^\(?[A-D][.)]/i.test(tail[1])) { queue.push(tail[1], `Answer: ${tail[2]}`); } else queue.push(raw);
  }
  for (const raw of queue) {
    // An answer list at the end, such as "Answer Key" then "1. B  2. C ...".
    if (/^(answer\s*key|answers|key)\s*[:.]?\s*$/i.test(raw)) { finish(); inKey = true; continue; }
    if (inKey) { for (const m of raw.matchAll(/(\d+)\s*[.):\-]+\s*\(?([A-D])\)?(?![a-z])/gi)) key[Number(m[1])] = m[2].toUpperCase(); continue; }
    const ans = raw.match(/^(?:correct\s+)?(?:ans(?:wer)?)\s*[:=.\-]?\s*\(?([A-D])\b/i);
    if (ans) { if (cur) cur.answer = ans[1].toUpperCase(); continue; }
    if (/^\(?[A-D][.)]\s*\S/i.test(raw) && !/^\(?[A-D]\.[^\s]/i.test(raw) && cur) {
      // One line may hold several options: "A) 11  B) 30  C) 56  D) 25".
      for (const part of raw.split(/\s+(?=\(?[B-D][.)]\s*\S)/i)) {
        const m = part.match(/^\(?([A-D])[.)]\s*(.*)$/i);
        if (m) cur.options.push(m[2]); else if (cur.options.length) cur.options[cur.options.length - 1] += " " + part;
      }
      continue;
    }
    if (!cur || cur.answer || number.test(raw)) {
      finish();
      const n = raw.match(/^(?:Q\s*)?(\d+)\s*[.):]\s+/i);
      cur = fresh(raw.replace(number, ""));
      cur.n = n ? Number(n[1]) : 0;
      continue;
    }
    if (cur.options.length) cur.options[cur.options.length - 1] += " " + raw;
    else cur.q += " " + raw;
  }
  finish();
  done.forEach((d, i) => { if (!d.answer) d.answer = key[d.n || i + 1] || ""; });
  return done.map((d) => [d.q, ...d.options.map((o, j) => `${LETTERS[j] || "?"}) ${o}`), d.answer ? `Answer: ${d.answer}` : "Answer:"].join("\n")).join("\n\n");
}

export const score = (chosen, correct) => correct.filter((value, i) => chosen[i] === value).length;

// Turns checked questions back into typed text (used by "Go back and edit").
export function questionsToText({ questions, answers }) {
  return questions.map((item, i) => [
    item.q, ...item.options.map((o, j) => `${LETTERS[j]}) ${o}`), `Answer: ${answers[i] >= 0 ? LETTERS[answers[i]] : ""}`
  ].join("\n")).join("\n\n");
}

// Reads "Chapter: ...", "Maximum Marks: 20" and "Time: 30 Minutes" lines from the top of a paper.
export function readHeader(lines) {
  const found = {};
  for (const raw of lines.slice(0, 60)) {
    const line = raw.replace(/\s+/g, " ").trim();
    let m;
    if (!found.chapter && (m = line.match(/^chapter\s*[:\-–]\s*(.+)$/i))) found.chapter = m[1].trim().slice(0, 100);
    if (!found.maxMarks && (m = line.match(/^(?:maximum|max\.?|total)\s*marks\s*[:\-–=]?\s*(\d{1,4})\b/i)) && m[1] >= 1 && m[1] <= 1000) found.maxMarks = Number(m[1]);
    if (!found.minutes && (m = line.match(/^(?:time(?:\s*allowed)?|duration)\s*[:\-–=]?\s*(\d{1,3})\s*(?:min|minutes)?\b/i)) && m[1] >= 1 && m[1] <= 300) found.minutes = Number(m[1]);
    // A single line may hold both: "Maximum Marks: 20     Time: 30 Minutes".
    if (!found.minutes && (m = line.match(/\btime\s*[:\-–=]\s*(\d{1,3})\s*min/i)) && m[1] >= 1 && m[1] <= 300) found.minutes = Number(m[1]);
    if (!found.maxMarks && (m = line.match(/\bmaximum\s*marks\s*[:\-–=]\s*(\d{1,4})\b/i)) && m[1] >= 1 && m[1] <= 1000) found.maxMarks = Number(m[1]);
  }
  return found;
}
