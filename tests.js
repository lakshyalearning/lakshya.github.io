// Subjects, the question format and the built-in sample questions.
export const SUBJECTS = ["Maths", "English", "Hindi", "Science", "Social Studies", "Computer Science"];
export const LETTERS = ["A", "B", "C", "D"];

// Reads questions typed as:  question, then A) B) C) D), then "Answer: B".
// A blank line separates one question from the next.
export function parseQuestions(text) {
  // A question ends at its "Answer:" line, so blank lines between questions are optional.
  const blocks = [];
  let current = [];
  for (const line of text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    current.push(line);
    if (/^Answer\s*[:=-]/i.test(line)) { blocks.push(current.join("\n")); current = []; }
  }
  if (current.length) blocks.push(current.join("\n"));
  if (!blocks.length) throw new Error("Please type at least one question.");
  if (blocks.length > 50) throw new Error("A test can have up to 50 questions.");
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

// Turns a spreadsheet saved as CSV into the typed format above.
// Columns: question, A, B, C, D, answer (A to D). A first row of headings is skipped.
export function csvToText(csv) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const text = csv.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c === "\n" ? " " : c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === ";" || c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell);
  rows.push(row);
  const data = rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
  if (data.length && /^answer|^correct/i.test(data[0][5] || "")) data.shift();
  return data.map((r, i) => {
    if (r.length < 6 || r.slice(0, 6).some((x) => !x)) {
      throw new Error(`Row ${i + 1}: it needs the question, 4 options and the answer letter.`);
    }
    return [r[0], ...LETTERS.map((l, j) => `${l}) ${r[j + 1]}`), `Answer: ${r[5].replace(/[^A-Da-d]/g, "").charAt(0).toUpperCase()}`].join("\n");
  }).join("\n\n");
}

// Turns lines read from a PDF into the typed format above. Handles numbered or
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

// Each row: question, four options, position of the right one (0 = A).
const sample = (rows) => ({
  questions: rows.map(([q, a, b, c, d]) => ({ q, options: [a, b, c, d] })),
  answers: rows.map((row) => row[5])
});

export const SAMPLE_TESTS = {
  "Maths": sample([
    ["What is 3/4 + 1/8?", "4/12", "7/8", "1/2", "5/8", 1],
    ["If 2x + 5 = 17, what is x?", "11", "7", "6", "5", 2],
    ["What is the sum of the angles of a triangle?", "180°", "90°", "270°", "360°", 0],
    ["What is 15% of 200?", "15", "20", "25", "30", 3],
    ["Which of these is a prime number?", "21", "27", "29", "33", 2]
  ]),
  "English": sample([
    ["Which word is a noun in “The dog runs quickly”?", "runs", "dog", "quickly", "The", 1],
    ["What is the past tense of “go”?", "goed", "gone", "going", "went", 3],
    ["Which word means the same as “happy”?", "joyful", "angry", "tired", "worried", 0],
    ["Choose the correct word: “She ___ to school every day.”", "go", "going", "goes", "gone", 2],
    ["What is the opposite of “ancient”?", "old", "modern", "historic", "early", 1]
  ]),
  "Hindi": sample([
    ["‘लड़का’ शब्द का बहुवचन क्या है?", "लड़की", "लड़के", "लड़कियाँ", "लड़काएँ", 1],
    ["‘दिन’ का विलोम शब्द क्या है?", "रात", "सुबह", "शाम", "दोपहर", 0],
    ["‘जल’ का पर्यायवाची शब्द कौन-सा है?", "अग्नि", "वायु", "पानी", "भूमि", 2],
    ["हिंदी किस लिपि में लिखी जाती है?", "रोमन", "गुरुमुखी", "फ़ारसी", "देवनागरी", 3],
    ["‘राम खाना खाता है।’ इस वाक्य में व्यक्तिवाचक संज्ञा कौन-सी है?", "खाना", "राम", "खाता", "है", 1]
  ]),
  "Science": sample([
    ["Which gas do plants take in during photosynthesis?", "Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen", 2],
    ["At what temperature does water boil at sea level?", "100 °C", "50 °C", "0 °C", "212 °C", 0],
    ["Which organ pumps blood around the body?", "Lungs", "Brain", "Liver", "Heart", 3],
    ["What is the chemical formula of water?", "CO2", "H2O", "O2", "NaCl", 1],
    ["What is the SI unit of force?", "Joule", "Watt", "Newton", "Pascal", 2]
  ]),
  "Social Studies": sample([
    ["Which is the largest continent?", "Africa", "Asia", "Europe", "Antarctica", 1],
    ["Who was the first Prime Minister of India?", "Jawaharlal Nehru", "Mahatma Gandhi", "Rajendra Prasad", "Sardar Patel", 0],
    ["What is the line at 0° latitude called?", "Prime Meridian", "Tropic of Cancer", "Arctic Circle", "Equator", 3],
    ["In which year did the Constitution of India come into effect?", "1947", "1949", "1950", "1952", 2],
    ["What is the capital of Telangana?", "Warangal", "Hyderabad", "Vijayawada", "Nizamabad", 1]
  ]),
  "Computer Science": sample([
    ["What does CPU stand for?", "Central Processing Unit", "Computer Personal Unit", "Central Program Utility", "Control Printing Unit", 0],
    ["Which of these is an input device?", "Monitor", "Printer", "Keyboard", "Speaker", 2],
    ["How many bits are in one byte?", "4", "8", "16", "32", 1],
    ["Which language is used to structure web pages?", "HTML", "SQL", "Excel", "BIOS", 0],
    ["What is the decimal number 5 in binary?", "100", "111", "110", "101", 3]
  ])
};
