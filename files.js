// Prepares pictures and PDFs so they are small enough to save in the database.
const MAX_BYTES = 700000;

// Shrinks a picture in the browser and returns it as a JPEG data address.
export async function toJpeg(file, size, quality, square) {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const sw = square ? side : picture.width, sh = square ? side : picture.height;
  const scale = Math.min(1, size / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const paint = canvas.getContext("2d");
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

const base64Of = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1]);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

export async function prepareUpload(file) {
  if (file.type === "application/pdf") {
    if (file.size > MAX_BYTES) throw new Error("This PDF is larger than 700 KB. Please upload a smaller file or a photo.");
    return { type: "application/pdf", fileName: file.name.slice(-100), data: await base64Of(file) };
  }
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo or a PDF.");
  for (const [size, quality] of [[1800, 0.8], [1500, 0.7], [1200, 0.6], [900, 0.5]]) {
    const data = (await toJpeg(file, size, quality, false)).split(",")[1];
    if (data.length * 0.75 <= MAX_BYTES) {
      return { type: "image/jpeg", fileName: `${file.name.replace(/\.[^.]*$/, "").slice(0, 90)}.jpg`, data };
    }
  }
  throw new Error("This photo is too large. Please choose a smaller one.");
}
