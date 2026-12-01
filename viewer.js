// Popup window that shows chapter videos and PDFs without leaving the page.
import { fileLink } from "./auth.js";

const PDF_LIBRARY = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/";
const MAX_PAGES = 60;

// Works out how a web link can be shown in the popup. Returns null if it cannot.
export function viewable(address) {
  let url;
  try { url = new URL(address); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const path = url.pathname;
  const id = (value) => (/^[\w-]{6,}$/.test(value || "") ? value : null);
  const frame = (src, types) => ({ tag: "iframe", src, types });

  if (["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) {
    const video = id(host === "youtu.be" ? path.split("/")[1]
      : path === "/watch" ? url.searchParams.get("v")
      : path.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]);
    return video ? frame(`https://www.youtube-nocookie.com/embed/${video}?rel=0`, ["video"]) : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const found = path.match(/^\/(?:video\/)?(\d+)(?:\/(\w+))?\/?$/);
    const secret = found?.[2] || url.searchParams.get("h");
    return found ? frame(`https://player.vimeo.com/video/${found[1]}${secret ? `?h=${encodeURIComponent(secret)}` : ""}`, ["video"]) : null;
  }
  if (host === "drive.google.com") {
    const file = id(path.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get("id"));
    const key = url.searchParams.get("resourcekey");
    return file ? frame(`https://drive.google.com/file/d/${file}/preview${key ? `?resourcekey=${encodeURIComponent(key)}` : ""}`, ["video", "pdf"]) : null;
  }
  if (host === "docs.google.com") {
    const found = path.match(/^\/(document|presentation|spreadsheets)\/d\/([^/]+)/);
    return found && id(found[2]) ? frame(`https://docs.google.com/${found[1]}/d/${found[2]}/preview`, ["pdf"]) : null;
  }
  if (/\.(mp4|webm|ogv)$/i.test(path)) return { tag: "video", src: url.href, types: ["video"] };
  if (/\.pdf$/i.test(path)) return { tag: "iframe", src: url.href, types: ["pdf"], plainPdf: true };
  return null;
}

let dialog;
let request = 0;
const part = (name) => dialog.querySelector(`.viewer-${name}`);

function build() {
  dialog = document.createElement("dialog");
  dialog.className = "viewer";
  dialog.setAttribute("aria-labelledby", "viewer-title");
  dialog.innerHTML = `<div class="viewer-head"><h2 id="viewer-title" class="viewer-title"></h2>
    <span class="viewer-actions"></span><button type="button" class="viewer-close">Close ✕</button></div>
    <p class="viewer-note" role="status"></p><div class="viewer-body" tabindex="0"></div>`;
  part("close").addEventListener("click", () => dialog.close());
  // A click on the dark area around the popup closes it.
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  // Emptying the popup stops any video that is playing.
  dialog.addEventListener("close", () => {
    request += 1;
    part("body").replaceChildren();
    document.documentElement.classList.remove("viewer-open");
  });
  document.body.append(dialog);
}

const note = (text) => { part("note").textContent = text; };

// Draws each PDF page, so uploaded PDFs also open on phones.
async function drawPdf(record, mine) {
  const pdfjs = await import(`${PDF_LIBRARY}legacy/build/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDF_LIBRARY}legacy/build/pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({
    data: Uint8Array.from(atob(record.data), (c) => c.charCodeAt(0)),
    cMapUrl: `${PDF_LIBRARY}cmaps/`, cMapPacked: true,
    standardFontDataUrl: `${PDF_LIBRARY}standard_fonts/`, isEvalSupported: false
  });
  try {
    const pdf = await task.promise;
    const count = Math.min(pdf.numPages, MAX_PAGES);
    for (let number = 1; number <= count && mine === request; number += 1) {
      const page = await pdf.getPage(number);
      const width = Math.min(900, Math.max(200, part("body").clientWidth - 24));
      const sharpness = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: width * sharpness / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `Page ${number} of ${pdf.numPages}`);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      if (mine !== request) return;
      part("body").append(canvas);
      note(pdf.numPages > MAX_PAGES && number === count ? `Showing ${count} pages. Press Download to see all.` : "");
    }
  } finally {
    await task.destroy();
  }
}

function showLink(title, address) {
  const view = viewable(address);
  const link = document.createElement("a");
  link.href = address;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Open in new tab";
  if (!view) {
    note("This link cannot be shown here. Press Open in new tab.");
    if (/^https:\/\//i.test(address)) part("actions").append(link);
    return;
  }
  part("actions").append(link);
  const media = document.createElement(view.tag);
  media.src = view.src;
  if (view.tag === "video") {
    media.controls = true;
    media.playsInline = true;
    media.addEventListener("error", () => note("This video cannot be played here. Press Open in new tab."));
  } else {
    media.title = title;
    media.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    media.referrerPolicy = "strict-origin-when-cross-origin";
  }
  if (view.plainPdf) note("If the PDF does not appear, press Open in new tab.");
  part("body").append(media);
}

// Open with { title, url } for a link, or { title, load } for an uploaded file.
// `video` gives the popup a wide video shape.
export async function openViewer({ title, url, load, video = false }) {
  if (!dialog) build();
  const mine = (request += 1);
  part("title").textContent = title;
  part("actions").replaceChildren();
  part("body").replaceChildren();
  note("");
  dialog.classList.toggle("is-video", video);
  document.documentElement.classList.add("viewer-open");
  if (!dialog.open) dialog.showModal();
  if (url) return showLink(title, url);

  note("Loading…");
  try {
    const record = await load();
    if (mine !== request) return;
    part("actions").append(fileLink(record));
    if (record.type === "image/jpeg") {
      const picture = document.createElement("img");
      picture.alt = title;
      picture.src = `data:image/jpeg;base64,${record.data}`;
      part("body").append(picture);
      note("");
    } else {
      await drawPdf(record, mine);
    }
  } catch {
    if (mine === request) {
      note(part("actions").childElementCount ? "This file cannot be shown here. Press Download to open it."
        : "This file could not be loaded. Please check your internet and try again.");
    }
  }
}
