import { openOptionsPage } from "../lib/browser-api.js";
import { copyText } from "../lib/clipboard.js";
import { iconElement, iconMarkup } from "../lib/icons.js";
import { categoryName, fieldLabel, fieldPreview, loadState, pinnedFields, subscribe } from "../lib/store.js";

const SEARCH_THRESHOLD = 6;

const listEl = document.getElementById("pinList");
const pinCountEl = document.getElementById("pinCount");
const optionsBtn = document.getElementById("optionsBtn");
const manageBtn = document.getElementById("manageBtn");
const searchWrapEl = document.getElementById("searchWrap");
const searchIconEl = document.getElementById("searchIcon");
const searchInputEl = document.getElementById("search");
const toastEl = document.getElementById("toast");

let state = null;
let visible = [];
let toastTimer = 0;

optionsBtn.append(iconElement("gear"));
searchIconEl.append(iconElement("search"));

optionsBtn.addEventListener("click", openOptionsPage);
manageBtn.addEventListener("click", openOptionsPage);
searchInputEl.addEventListener("input", renderList);

document.addEventListener("keydown", (event) => {
  if (event.target === searchInputEl && event.key !== "Escape") return;
  if (event.key === "Escape" && event.target === searchInputEl && searchInputEl.value) {
    searchInputEl.value = "";
    renderList();
    return;
  }
  const digit = Number.parseInt(event.key, 10);
  if (!Number.isNaN(digit) && digit >= 1 && digit <= 9 && visible[digit - 1]) {
    event.preventDefault();
    const row = listEl.querySelector(`[data-index="${digit - 1}"]`);
    handleCopy(visible[digit - 1], row);
  }
});

subscribe((next) => {
  state = next;
  render();
});

init();

async function init() {
  state = await loadState();
  render();
}

function render() {
  if (!state) return;
  const pins = pinnedFields(state);
  pinCountEl.textContent = pins.length ? String(pins.length) : "";
  searchWrapEl.hidden = pins.length <= SEARCH_THRESHOLD;
  if (searchWrapEl.hidden) searchInputEl.value = "";
  renderList();
}

function renderList() {
  if (!state) return;
  const pins = pinnedFields(state);
  const query = searchInputEl.value.trim().toLowerCase();
  visible = query
    ? pins.filter((field) =>
        `${fieldLabel(field)} ${field.text || ""}`.toLowerCase().includes(query)
      )
    : pins;

  listEl.replaceChildren();

  if (!pins.length) {
    listEl.append(
      emptyState(
        "No pinned snippets yet",
        "Open the manager, then use the ★ button on any snippet to pin it here for one-click copying."
      )
    );
    return;
  }

  if (!visible.length) {
    listEl.append(emptyState("No matches", "Nothing here matches your filter."));
    return;
  }

  visible.forEach((field, index) => listEl.append(pinRow(field, index)));
}

function pinRow(field, index) {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "pin-item animate-in";
  row.dataset.index = String(index);
  row.style.setProperty("--i", String(index));
  row.title = "Click to copy";

  const badge = document.createElement("span");
  badge.className = "pin-index";
  badge.textContent = index < 9 ? String(index + 1) : "•";

  const body = document.createElement("span");
  body.className = "pin-body";

  const label = document.createElement("span");
  label.className = "pin-label";
  label.textContent = fieldLabel(field);

  const preview = document.createElement("span");
  preview.className = "pin-preview";
  preview.textContent = fieldPreview(field, 60);

  const category = document.createElement("span");
  category.className = "pin-category";
  category.textContent = categoryName(state, field.categoryId);

  body.append(label, preview, category);

  const action = document.createElement("span");
  action.className = "pin-action";
  action.innerHTML = iconMarkup("copy");

  row.append(badge, body, action);
  row.addEventListener("click", () => handleCopy(field, row));
  return row;
}

function emptyState(title, text) {
  const wrap = document.createElement("div");
  wrap.className = "empty";

  const star = document.createElement("span");
  star.className = "empty-star";
  star.innerHTML = iconMarkup("star");

  const heading = document.createElement("div");
  heading.className = "empty-title";
  heading.textContent = title;

  const body = document.createElement("p");
  body.className = "empty-text";
  body.textContent = text;

  const action = document.createElement("button");
  action.type = "button";
  action.className = "btn primary";
  action.innerHTML = `${iconMarkup("gear")}<span>Open manager</span>`;
  action.addEventListener("click", openOptionsPage);

  wrap.append(star, heading, body, action);
  return wrap;
}

async function handleCopy(field, row) {
  const ok = await copyText(field.text);

  if (row) {
    row.classList.remove("copied", "failed");
    void row.offsetWidth; // restart the flash animation
    row.classList.add(ok ? "copied" : "failed");
    const action = row.querySelector(".pin-action");
    if (action) action.innerHTML = iconMarkup(ok ? "check" : "copy");
    window.setTimeout(() => {
      row.classList.remove("copied", "failed");
      if (action) action.innerHTML = iconMarkup("copy");
    }, 900);
  }

  showToast(ok ? "Copied — ready to paste" : "Copy failed", !ok);
}

function showToast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.className = `toast show${isError ? " err" : ""}`;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.className = "toast";
  }, 1200);
}
