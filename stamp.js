// Adds the academy logo (top left) and a footer to every page of an uploaded worksheet.
// The page is made a little taller, so none of the worksheet is covered.
const PDF_LIBRARY = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js";
const ACADEMY = "Lakshya Learning Academy \u2022 Hyderabad";
const WEBSITE = "www.lakshyalearn.com";
const TEAL = [14, 150, 120];
const GREY = [80, 80, 80];

async function loadLogo() {
  const response = await fetch("worksheet-header.jpg");
  if (!response.ok) throw new Error("The logo could not be loaded. Please try again.");
  return response.blob();
}

// Sizes below are for an A4 page (595 wide) and grow or shrink with the page.
function layout(width, height, logo) {
  const unit = Math.min(width, height) / 595;
  const logoWidth = 170 * unit;
  const logoHeight = logoWidth * logo.height / logo.width;
  return { unit, logoWidth, logoHeight, header: logoHeight + 16 * unit, footer: 34 * unit,
    margin: 28 * unit, textSize: 9 * unit };
}

async function stampPdf(file) {
  const { PDFDocument, StandardFonts, degrees, rgb } = await import(PDF_LIBRARY).catch(() => {
    throw new Error("The logo tool could not be loaded. Please check your internet and refresh the page.");
  });
  let pdf;
  try {
    pdf = await PDFDocument.load(await file.arrayBuffer());
  } catch {
    throw new Error("This PDF is password-protected or damaged, so the logo cannot be added. Save an unlocked copy and try again.");
  }
  const logo = await pdf.embedJpg(await (await loadLogo()).arrayBuffer());
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const white = rgb(1, 1, 1);
  const teal = rgb(...TEAL.map((v) => v / 255));
  const grey = rgb(...GREY.map((v) => v / 255));
  const pages = pdf.getPages();

  pages.forEach((page, index) => {
    const { x, y, width, height } = page.getCropBox();
    // A page may be stored turned; everything here is placed as the reader sees it.
    const turn = ((page.getRotation().angle % 360) + 360) % 360;
    const [seenWidth, seenHeight] = turn % 180 ? [height, width] : [width, height];
    const { unit, logoWidth, logoHeight, header, footer, margin, textSize } = layout(seenWidth, seenHeight, logo);
    // Turns "right and up from the worksheet's bottom left corner" into page coordinates.
    const at = (right, up) => ({
      0: { x: x + right, y: y + up },
      90: { x: x + width - up, y: y + right },
      180: { x: x + width - right, y: y + height - up },
      270: { x: x + up, y: y + height - right }
    })[turn];
    const rotate = degrees(turn);

    const a = at(0, -footer);
    const b = at(seenWidth, seenHeight + header);
    const box = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
    page.setMediaBox(...box);
    page.setCropBox(...box);

    page.drawRectangle({ ...at(0, seenHeight), width: seenWidth, height: header, color: white, rotate });
    page.drawRectangle({ ...at(0, -footer), width: seenWidth, height: footer, color: white, rotate });
    page.drawImage(logo, { ...at(margin, seenHeight + 10 * unit), width: logoWidth, height: logoHeight, rotate });
    for (const up of [seenHeight + 4 * unit, -8 * unit]) {
      page.drawLine({ start: at(margin, up), end: at(seenWidth - margin, up), thickness: unit, color: teal });
    }
    const write = (text, left) =>
      page.drawText(text, { ...at(left, -22 * unit), size: textSize, font, color: grey, rotate });
    const textWidth = (text) => font.widthOfTextAtSize(text, textSize);
    const number = `Page ${index + 1} of ${pages.length}`;
    write(ACADEMY, margin);
    write(WEBSITE, (seenWidth - textWidth(WEBSITE)) / 2);
    write(number, seenWidth - margin - textWidth(number));
  });
  return new File([await pdf.save()], file.name, { type: "application/pdf" });
}

async function stampPhoto(file) {
  const [photo, logo] = await Promise.all([createImageBitmap(file), createImageBitmap(await loadLogo())]);
  const scale = Math.min(1, 1800 / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const { unit, logoWidth, logoHeight, header, footer, margin, textSize } = layout(width, height, logo);
  const top = Math.round(header);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = top + height + Math.round(footer);
  const paint = canvas.getContext("2d");
  paint.imageSmoothingQuality = "high";
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(logo, margin, 6 * unit, logoWidth, logoHeight);
  paint.drawImage(photo, 0, top, width, height);
  paint.fillStyle = `rgb(${TEAL})`;
  for (const line of [top - 4 * unit, top + height + 8 * unit]) {
    paint.fillRect(margin, line - unit / 2, width - 2 * margin, unit);
  }
  paint.fillStyle = `rgb(${GREY})`;
  paint.font = `${textSize}px Helvetica, Arial, sans-serif`;
  const baseline = top + height + 22 * unit;
  paint.fillText(ACADEMY, margin, baseline);
  paint.textAlign = "right";
  paint.fillText(WEBSITE, width - margin, baseline);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  return new File([blob], file.name, { type: "image/jpeg" });
}

export async function addLogo(file) {
  if (file.type === "application/pdf") return stampPdf(file);
  if (file.type.startsWith("image/")) return stampPhoto(file);
  return file;
}
