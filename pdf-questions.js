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
      for (const row of rows) {
        row.items.sort((a, b) => a.transform[4] - b.transform[4]);
        lines.push(row.items.map((i) => i.str).join(" "));
      }
    }
  } finally {
    task.destroy();
  }
  return lines;
}
