// Reads the text of an MCQ PDF (one that was typed, not a scan) as a list of lines.
const PDF_LIBRARY = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/";
const MAX_PAGES = 30;

export async function pdfLines(file) {
  const pdfjs = await import(`${PDF_LIBRARY}legacy/build/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDF_LIBRARY}legacy/build/pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: `${PDF_LIBRARY}cmaps/`, cMapPacked: true,
    standardFontDataUrl: `${PDF_LIBRARY}standard_fonts/`, isEvalSupported: false
  });
  const lines = [];
  try {
    const pdf = await task.promise;
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number += 1) {
      const content = await (await pdf.getPage(number)).getTextContent();
      // Words on the same height make one line, read from left to right.
      const rows = [];
      for (const item of content.items) {
        if (!item.str || !item.str.trim()) continue;
        const y = item.transform[5];
        const row = rows.find((r) => Math.abs(r.y - y) < 3);
        if (row) row.items.push(item); else rows.push({ y, items: [item] });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) row.items.sort((a, b) => a.transform[4] - b.transform[4]);
      // A fraction drawn as two stacked lines next to text (3 over 4): join as "3/4".
      // A fraction can be drawn as the top number above a line and the bottom number below it
      // (next to an "(a)" label, or inside a sentence). Join them as "3/4".
      const label = /^\(?[A-Da-d][.)]?\)?$/;
      const part = /^[\d.+\-−×x√π]{1,6}$/i; // what can sit above or below a fraction line
      const shortRow = (r) => r && r.items.length === 1 && part.test(r.items[0].str.trim());
      const height = (r) => r.items[0].height || 10;
      const centre = (i) => i.transform[4] + (i.width || 0) / 2;
      const joined = [];
      for (let k = 0; k < rows.length; k += 1) {
        const [top, mid, low] = [rows[k], rows[k + 1], rows[k + 2]];
        let done = false;
        if (shortRow(top) && shortRow(low) && mid && top.y - mid.y > 0 && top.y - mid.y < 2.4 * height(top)
          && mid.y - low.y > 0 && mid.y - low.y < 2.4 * height(top)
          && Math.abs(centre(top.items[0]) - centre(low.items[0])) < 10) {
          const fraction = { ...top.items[0], str: `${top.items[0].str.trim()}/${low.items[0].str.trim()}` };
          if (mid.items.length === 1 && label.test(mid.items[0].str.trim())) {
            mid.items.push({ ...fraction, transform: [1, 0, 0, 1, mid.items[0].transform[4] + 40, mid.y] });
            done = true;
          } else {
            // Inside a sentence: put it in the gap that sits under the top number.
            const c = centre(top.items[0]);
            const gap = mid.items.findIndex((item, n) => n < mid.items.length - 1
              && item.transform[4] + (item.width || 0) <= c + 2 && mid.items[n + 1].transform[4] >= c - 2);
            if (gap >= 0) { mid.items.splice(gap + 1, 0, { ...fraction, transform: [1, 0, 0, 1, c, mid.y] }); done = true; }
          }
          if (done) { joined.push(mid); k += 2; }
        }
        if (!done) joined.push(top);
      }
      rows.length = 0;
      rows.push(...joined);
      const kept = [];
      for (const row of rows) {
        const above = kept[kept.length - 1];
        const lone = row.items.length === 1 ? row.items[0] : null;
        if (above && lone && /^[\d.+\-−×x√π]{1,6}$/i.test(lone.str.trim()) && above.y - row.y < 2.4 * (lone.height || 10)) {
          const top = above.items.find((i) => /^[\d.+\-−×x√π]{1,6}$/i.test(i.str.trim()) && Math.abs(centre(i) - centre(lone)) < 6);
          if (top && above.items.indexOf(top) > 0) {
            top.str = `${top.str.trim()}/${lone.str.trim()}`;
            continue;
          }
        }
        kept.push(row);
      }
      for (const row of kept) {
        const text = row.items.map((i) => i.str).join(" ");
        if (!/^page\s+\d+(\s+of\s+\d+)?$/i.test(text.trim())) lines.push(text);
      }
    }
  } finally {
    task.destroy();
  }
  return lines;
}

// Reads a Word (.docx) file as a list of lines.
const WORD_LIBRARY = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";
let wordReader;

export async function wordLines(file) {
  wordReader ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = WORD_LIBRARY;
    script.onload = () => resolve(window.mammoth);
    script.onerror = () => { wordReader = null; reject(new Error("The Word reader could not load. Please check the internet and try again.")); };
    document.head.append(script);
  });
  const mammoth = await wordReader;
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value.split(/\r?\n/);
}
