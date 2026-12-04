// Adds filter boxes (grade, subject, search) above a table. The boxes list only the
// values found in the table, and they keep working when the table is refreshed.
import { GRADES } from "./auth.js";
import { SUBJECTS } from "./tests.js";

const STYLE = `
.filter-bar{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 14px;margin:0 0 12px}
.filter-bar label{display:flex;flex-direction:column;gap:4px;margin:0;font-weight:700;font-size:.85rem;color:#18202b}
.filter-bar select,.filter-bar input{width:auto;min-width:150px;max-width:100%;margin:0;border:1px solid #d9dde4;border-radius:8px;padding:8px 10px;font:inherit;font-weight:500;background:#fff}
.filter-bar button{border:0;background:none;color:#5967d9;font:inherit;font-weight:750;padding:8px 4px;cursor:pointer}
.filter-note{margin:0 0 10px;font-size:.88rem;color:#626d7c}
tbody tr[hidden]{display:none!important}
@media(max-width:600px){.filter-bar label{flex:1 1 140px}.filter-bar select,.filter-bar input{width:100%;min-width:0}}
`;

// options: { grade: columnNumber, subject: columnNumber, search: true }  (columns start at 0)
export function addFilters(tbody, { grade, subject, search = false }) {
  if (!document.getElementById("filter-style")) {
    const style = document.createElement("style");
    style.id = "filter-style";
    style.textContent = STYLE;
    document.head.append(style);
  }
  const table = tbody.closest("table");
  const wrap = table.closest(".table-wrap");
  const bar = document.createElement("div");
  bar.className = "filter-bar";
  const note = document.createElement("p");
  note.className = "filter-note";
  note.hidden = true;
  note.setAttribute("role", "status");
  // Inside the table's box, so the filters hide together with the table.
  if (wrap) wrap.prepend(bar, note); else table.before(bar, note);

  const make = (labelText, order, column) => {
    const label = document.createElement("label");
    const select = document.createElement("select");
    select.append(new Option(`All ${labelText.toLowerCase()}s`, ""));
    label.append(labelText, select);
    bar.append(label);
    select.addEventListener("change", apply);
    return { select, order, column };
  };
  const grades = grade === undefined ? null : make("Grade", GRADES, grade);
  const subjects = subject === undefined ? null : make("Subject", SUBJECTS, subject);
  let box = null;
  if (search) {
    const label = document.createElement("label");
    box = document.createElement("input");
    box.type = "search";
    box.placeholder = "Type to search";
    label.append("Search", box);
    bar.append(label);
    box.addEventListener("input", apply);
  }
  const clear = document.createElement("button");
  clear.type = "button";
  clear.textContent = "Clear filters";
  clear.addEventListener("click", () => {
    [grades, subjects].forEach((f) => { if (f) f.select.value = ""; });
    if (box) box.value = "";
    apply();
  });
  bar.append(clear);

  const dataRows = () => [...tbody.rows].filter((row) => row.cells.length > 1);
  const cellText = (row, column) => (row.cells[column]?.textContent || "").trim();

  // Keeps the choices in step with what the table holds (and keeps the chosen one).
  function refreshChoices() {
    for (const f of [grades, subjects]) {
      if (!f) continue;
      const found = new Set(dataRows().map((row) => cellText(row, f.column)).filter(Boolean));
      const list = [...f.order.filter((x) => found.has(x)), ...[...found].filter((x) => !f.order.includes(x)).sort()];
      const chosen = f.select.value;
      if ([...f.select.options].slice(1).map((o) => o.value).join("|") === list.join("|")) continue;
      f.select.replaceChildren(f.select.options[0], ...list.map((x) => new Option(x, x)));
      f.select.value = list.includes(chosen) ? chosen : "";
    }
  }

  function apply() {
    const rows = dataRows();
    const text = box ? box.value.trim().toLowerCase() : "";
    let shown = 0;
    for (const row of rows) {
      const ok = (!grades || !grades.select.value || cellText(row, grades.column) === grades.select.value)
        && (!subjects || !subjects.select.value || cellText(row, subjects.column) === subjects.select.value)
        && (!text || row.textContent.toLowerCase().includes(text));
      row.hidden = !ok;
      if (ok) shown += 1;
    }
    const filtering = rows.length && (text || (grades && grades.select.value) || (subjects && subjects.select.value));
    note.hidden = !filtering;
    note.textContent = shown ? `Showing ${shown} of ${rows.length}.` : "Nothing matches these filters. Press Clear filters.";
    clear.hidden = !filtering;
  }

  new MutationObserver(() => { refreshChoices(); apply(); }).observe(tbody, { childList: true });
  refreshChoices();
  apply();
}
