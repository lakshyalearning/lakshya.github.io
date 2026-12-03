// Subjects and the question format.
export const SUBJECTS = ["Maths", "English", "Hindi", "Science", "Social Studies", "Computer Science"];
export const LETTERS = ["A", "B", "C", "D"];

// Reads questions typed as:  question, then A) B) C) D), then "Answer: B".
// A blank line separates one question from the next.
export function parseQuestions(text, limit = 50) {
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
    const answer = lines[5].match(/^Answer\s*[:=-]\s*([A-D])\s*$/i);
    if (!answer) fail('the last line must look like "Answer: B".');
    if (q.length > 500 || options.some((o) => o.length > 200)) fail("the text is too long.");
    questions.push({ q, options });
    answers.push(LETTERS.indexOf(answer[1].toUpperCase()));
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
  for (const raw of lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean)) {
    const ans = raw.match(/^(?:correct\s+)?(?:ans(?:wer)?)\s*[:=.\-]?\s*\(?([A-D])\b/i);
    if (ans) { if (cur) cur.answer = ans[1].toUpperCase(); continue; }
    if (/^\(?[A-D][.)]\s/i.test(raw) && cur) {
      // One line may hold several options: "A) 11  B) 30  C) 56  D) 25".
      for (const part of raw.split(/\s+(?=\(?[B-D][.)]\s)/i)) {
        const m = part.match(/^\(?([A-D])[.)]\s*(.*)$/i);
        if (m) cur.options.push(m[2]); else if (cur.options.length) cur.options[cur.options.length - 1] += " " + part;
      }
      continue;
    }
    if (!cur || cur.answer || number.test(raw)) { finish(); cur = fresh(raw.replace(number, "")); continue; }
    if (cur.options.length) cur.options[cur.options.length - 1] += " " + raw;
    else cur.q += " " + raw;
  }
  finish();
  return done.map((d, i) => [d.q, ...d.options.map((o, j) => `${LETTERS[j] || "?"}) ${o}`), d.answer ? `Answer: ${d.answer}` : "Answer:"].join("\n")).join("\n\n");
}

export const score = (chosen, correct) => correct.filter((value, i) => chosen[i] === value).length;
