// Adds the academy logo to the top of every page of an uploaded worksheet.
// The page is made a little taller, so none of the worksheet is covered.
const PDF_LIBRARY = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js";

async function loadLogo() {
  const response = await fetch("worksheet-header.jpg");
  if (!response.ok) throw new Error("The logo could not be loaded. Please try again.");
  return response.blob();
}

async function stampPdf(file) {
  const { PDFDocument, degrees, rgb } = await import(PDF_LIBRARY).catch(() => {
    throw new Error("The logo tool could not be loaded. Please check your internet and refresh the page.");
  });
  let pdf;
  try {
    pdf = await PDFDocument.load(await file.arrayBuffer());
  } catch {
    throw new Error("This PDF is password-protected or damaged, so the logo cannot be added. Save an unlocked copy and try again.");
  }
  const logo = await pdf.embedJpg(await (await loadLogo()).arrayBuffer());

  for (const page of pdf.getPages()) {
    const { x, y, width, height } = page.getCropBox();
    // A page may be stored turned; "top" means the top as the reader sees it.
    const turn = ((page.getRotation().angle % 360) + 360) % 360;
    const seenWidth = turn % 180 ? height : width;
    const logoWidth = Math.min(seenWidth * 0.4, 200);
    const logoHeight = logoWidth * logo.height / logo.width;
    const band = logoHeight * 1.3;

    const [box, strip] = {
      0: [[x, y, width, height + band], [x, y + height, width, band]],
      90: [[x - band, y, width + band, height], [x - band, y, band, height]],
      180: [[x, y - band, width, height + band], [x, y - band, width, band]],
      270: [[x, y, width + band, height], [x + width, y, band, height]]
    }[turn];
    page.setMediaBox(...box);
    page.setCropBox(...box);
    const [left, bottom, stripWidth, stripHeight] = strip;
    page.drawRectangle({ x: left, y: bottom, width: stripWidth, height: stripHeight, color: rgb(1, 1, 1) });

    // Centre the logo in the strip, turned the same way as the page.
    const angle = turn * Math.PI / 180;
    const dx = (logoWidth * Math.cos(angle) - logoHeight * Math.sin(angle)) / 2;
    const dy = (logoWidth * Math.sin(angle) + logoHeight * Math.cos(angle)) / 2;
    page.drawImage(logo, {
      x: left + stripWidth / 2 - dx, y: bottom + stripHeight / 2 - dy,
      width: logoWidth, height: logoHeight, rotate: degrees(turn)
    });
  }
  return new File([await pdf.save()], file.name, { type: "application/pdf" });
}

async function stampPhoto(file) {
  const [photo, logo] = await Promise.all([createImageBitmap(file), createImageBitmap(await loadLogo())]);
  const scale = Math.min(1, 1800 / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const logoWidth = Math.round(width * 0.4);
  const logoHeight = Math.round(logoWidth * logo.height / logo.width);
  const band = Math.round(logoHeight * 1.3);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height + band;
  const paint = canvas.getContext("2d");
  paint.imageSmoothingQuality = "high";
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(logo, Math.round((width - logoWidth) / 2), Math.round((band - logoHeight) / 2), logoWidth, logoHeight);
  paint.drawImage(photo, 0, band, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  return new File([blob], file.name, { type: "image/jpeg" });
}

export async function addLogo(file) {
  if (file.type === "application/pdf") return stampPdf(file);
  if (file.type.startsWith("image/")) return stampPhoto(file);
  return file;
}
