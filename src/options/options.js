import { copyText } from "../lib/clipboard.js";
import { iconElement, iconMarkup } from "../lib/icons.js";
import {
  createCategory,
  createField,
  emptyState,
  loadState,
  normalizeState,
  pinnedFields,
  saveState,
  serialize,
  subscribe
} from "../lib/store.js";

const listEl = document.getElementById("list");
const addBtn = document.getElementById("addBtn");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importInput = document.getElementById("importInput");
const statusEl = document.getElementById("status");
const categoryListEl = document.getElementById("categoryList");
const newCategoryBtn = document.getElementById("newCategoryBtn");
const renameCategoryBtn = document.getElementById("renameCategoryBtn");
const deleteCategoryBtn = document.getElementById("deleteCategoryBtn");
const activeCategoryLabelEl = document.getElementById("activeCategoryLabel");
const pinnedBadgeEl = document.getElementById("pinnedBadge");

const dialogEl = document.getElementById("promptDialog");
const dialogTitleEl = document.getElementById("promptTitle");
const dialogMessageEl = document.getElementById("promptMessage");
const dialogInputEl = document.getElementById("promptInput");
const dialogConfirmBtn = document.getElementById("promptConfirm");
const dialogCancelBtn = document.getElementById("promptCancel");

/** Collapse state is intentionally per-session, so every card opens collapsed. */
const expanded = new Map();

let state = emptyState();
let lastWritten = "";
let saveTimer = 0;
let statusTimer = 0;

init();

async function init() {
  state = await loadState();
  render();

  subscribe((next) => {
    // Ignore the echo of our own write; anything else came from another page.
    if (signature(next) === lastWritten) return;
    state = next;
    render();
  });
}

/* --- persistence -------------------------------------------------------- */

/** Stable fingerprint of a state, used to tell our own writes from foreign ones. */
function signature(value) {
  return JSON.stringify(normalizeState(serialize(value)));
}

function persist() {
  lastWritten = signature(state);
  return saveState(state);
}

function persistSoon() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persist, 300);
}

function fieldById(id) {
  return state.fields.find((field) => field.id === id);
}

/* --- rendering ---------------------------------------------------------- */

function render() {
  renderCategories();
  renderFields();
  renderPinnedBadge();
}

function renderPinnedBadge() {
  const count = pinnedFields(state).length;
  pinnedBadgeEl.textContent = count === 1 ? "1 pinned" : `${count} pinned`;
}

function activeCategory() {
  return state.categories.find((category) => category.id === state.activeCategoryId);
}

function renderCategories() {
  categoryListEl.replaceChildren();
  const active = activeCategory();
  activeCategoryLabelEl.textContent = active ? `Category: ${active.name}` : "";

  state.categories.forEach((category) => {
    const count = state.fields.filter((field) => field.categoryId === category.id).length;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `category-btn${category.id === state.activeCategoryId ? " active" : ""}`;

    const name = document.createElement("span");
    name.textContent = category.name;

    const badge = document.createElement("span");
    badge.className = "category-count";
    badge.textContent = String(count);

    btn.append(name, badge);
    btn.addEventListener("click", () => {
      if (state.activeCategoryId === category.id) return;
      state.activeCategoryId = category.id;
      persist();
      render();
    });
    categoryListEl.append(btn);
  });
}

function renderFields() {
  listEl.replaceChildren();
  const fields = state.fields.filter((field) => field.categoryId === state.activeCategoryId);

  if (!fields.length) {
    const placeholder = document.createElement("div");
    placeholder.className = "placeholder";
    placeholder.textContent = "No snippets in this category yet — click “Add snippet” to create one.";
    listEl.append(placeholder);
    return;
  }

  fields.forEach((field, index) => listEl.append(fieldCard(field, index)));
}

function fieldCard(field, index) {
  const item = document.createElement("article");
  item.className = `item${field.pinned ? " is-pinned" : ""}`;
  item.dataset.id = field.id;
  item.style.setProperty("--i", String(index));

  /* header row: subject + actions */
  const topRow = document.createElement("div");
  topRow.className = "top-row";

  const subjectWrap = document.createElement("div");
  subjectWrap.className = "subject-wrap";

  const subjectInput = document.createElement("input");
  subjectInput.className = "subject-input";
  subjectInput.type = "text";
  subjectInput.placeholder = "Subject — shown as the label in the popup";
  subjectInput.value = field.subject || "";
  subjectWrap.append(subjectInput);

  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";

  const pinBtn = iconButton("star", field.pinned ? "Unpin from popup" : "Pin to popup");
  pinBtn.classList.add("pin-btn");
  pinBtn.classList.toggle("pinned", field.pinned === true);
  pinBtn.setAttribute("aria-pressed", String(field.pinned === true));

  const editBtn = iconButton("edit", "Edit text");
  const saveBtn = iconButton("save", "Save text");
  const deleteBtn = iconButton("trash", "Delete snippet");
  deleteBtn.classList.add("danger-icon");
  saveBtn.hidden = true;

  toolbar.append(pinBtn, editBtn, saveBtn, deleteBtn);
  topRow.append(subjectWrap, toolbar);

  /* body: read-only display + editor */
  const display = document.createElement("div");
  display.className = "display";
  display.title = "Click to copy";
  setDisplayText(display, field.text);
  display.classList.toggle("collapsed", !expanded.get(field.id));

  const toggleWrap = document.createElement("div");
  toggleWrap.className = "toggle-wrap";
  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "toggle-btn";
  toggleBtn.textContent = expanded.get(field.id) ? "See less" : "See more";
  toggleWrap.append(toggleBtn);

  const editor = document.createElement("textarea");
  editor.className = "editor";
  editor.placeholder = "Type your text here…";
  editor.value = field.text || "";
  editor.hidden = true;

  const editorHint = document.createElement("div");
  editorHint.className = "editor-hint";
  editorHint.textContent = "Ctrl + Enter to save";
  editorHint.hidden = true;

  /* behaviour */
  subjectInput.addEventListener("input", () => {
    const target = fieldById(field.id);
    if (!target) return;
    target.subject = subjectInput.value;
    persistSoon();
  });

  display.addEventListener("click", async () => {
    const target = fieldById(field.id);
    const ok = await copyText(target?.text);
    display.classList.remove("copied");
    void display.offsetWidth; // restart the flash animation
    if (ok) display.classList.add("copied");
    showStatus(ok ? "Copied to clipboard." : "Nothing to copy.", ok ? "ok" : "err");
  });

  toggleBtn.addEventListener("click", () => {
    const next = !expanded.get(field.id);
    expanded.set(field.id, next);
    display.classList.toggle("collapsed", !next);
    toggleBtn.textContent = next ? "See less" : "See more";
  });

  pinBtn.addEventListener("click", () => {
    const target = fieldById(field.id);
    if (!target) return;
    target.pinned = !target.pinned;
    pinBtn.classList.toggle("pinned", target.pinned);
    pinBtn.classList.toggle("just-pinned", target.pinned);
    pinBtn.setAttribute("aria-pressed", String(target.pinned));
    pinBtn.title = target.pinned ? "Unpin from popup" : "Pin to popup";
    item.classList.toggle("is-pinned", target.pinned);
    window.setTimeout(() => pinBtn.classList.remove("just-pinned"), 420);
    persist();
    renderPinnedBadge();
    showStatus(target.pinned ? "Pinned to the popup." : "Unpinned.");
  });

  editBtn.addEventListener("click", () => {
    editor.value = fieldById(field.id)?.text ?? "";
    setEditing(true);
    autoSizeEditor(editor);
    editor.focus();
  });

  saveBtn.addEventListener("click", () => {
    const target = fieldById(field.id);
    if (!target) return;
    target.text = editor.value;
    setDisplayText(display, target.text);
    display.classList.toggle("collapsed", !expanded.get(field.id));
    setEditing(false);
    persist();
    showStatus("Snippet saved.");
  });

  deleteBtn.addEventListener("click", async () => {
    const label = (fieldById(field.id)?.subject || "").trim() || "this snippet";
    const ok = await confirmDialog({
      title: "Delete snippet",
      message: `Delete “${label}”? This cannot be undone.`,
      confirmText: "Delete",
      danger: true
    });
    if (!ok) return;
    state.fields = state.fields.filter((entry) => entry.id !== field.id);
    expanded.delete(field.id);
    persist();
    render();
    showStatus("Snippet deleted.");
  });

  editor.addEventListener("input", () => autoSizeEditor(editor));
  editor.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") saveBtn.click();
    if (event.key === "Escape") {
      event.preventDefault();
      setEditing(false);
    }
  });

  function setEditing(editing) {
    display.hidden = editing;
    toggleWrap.hidden = editing;
    editor.hidden = !editing;
    editorHint.hidden = !editing;
    editBtn.hidden = editing;
    saveBtn.hidden = !editing;
  }

  item.append(topRow, display, toggleWrap, editor, editorHint);
  return item;
}

function setDisplayText(display, text) {
  const value = text || "";
  display.textContent = value || "Empty snippet — click Edit to add text.";
  display.classList.toggle("empty", !value);
}

function iconButton(name, title) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "icon-btn";
  btn.title = title;
  btn.setAttribute("aria-label", title);
  btn.append(iconElement(name));
  return btn;
}

function autoSizeEditor(editorEl) {
  editorEl.style.height = "auto";
  editorEl.style.height = `${editorEl.scrollHeight}px`;
}

/* --- snippets and categories -------------------------------------------- */

addBtn.prepend(iconElement("plus"));
exportBtn.prepend(iconElement("download"));
importBtn.prepend(iconElement("upload"));

addBtn.addEventListener("click", () => {
  const field = createField(state.activeCategoryId);
  state.fields.push(field);
  persist();
  renderFields();
  renderCategories();
  const card = listEl.querySelector(`[data-id="${field.id}"]`);
  card?.scrollIntoView({ behavior: "smooth", block: "center" });
  card?.querySelector(".subject-input")?.focus();
  showStatus("Snippet added.");
});

newCategoryBtn.addEventListener("click", async () => {
  const name = await promptDialog({
    title: "Create category",
    message: "Categories group your snippets in this manager.",
    confirmText: "Create"
  });
  if (name === null) return;
  if (isDuplicateCategory(name)) return showStatus("That category name already exists.", "err");

  const category = createCategory(name);
  state.categories.push(category);
  state.activeCategoryId = category.id;
  persist();
  render();
  showStatus("Category created.");
});

renameCategoryBtn.addEventListener("click", async () => {
  const active = activeCategory();
  if (!active) return;

  const name = await promptDialog({
    title: "Rename category",
    value: active.name,
    confirmText: "Rename"
  });
  if (name === null) return;
  if (isDuplicateCategory(name, active.id)) return showStatus("That category name already exists.", "err");

  active.name = name;
  persist();
  renderCategories();
  showStatus("Category renamed.");
});

deleteCategoryBtn.addEventListener("click", async () => {
  if (state.categories.length <= 1) return showStatus("You need at least one category.", "err");

  const active = activeCategory();
  if (!active) return;
  const target = state.categories.find((category) => category.id !== active.id);

  const ok = await confirmDialog({
    title: "Delete category",
    message: `Delete “${active.name}”?\nIts snippets will be moved to “${target.name}”.`,
    confirmText: "Delete",
    danger: true
  });
  if (!ok) return;

  state.fields.forEach((field) => {
    if (field.categoryId === active.id) field.categoryId = target.id;
  });
  state.categories = state.categories.filter((category) => category.id !== active.id);
  state.activeCategoryId = target.id;
  persist();
  render();
  showStatus("Category deleted.");
});

function isDuplicateCategory(name, exceptId = null) {
  return state.categories.some(
    (category) => category.id !== exceptId && category.name.toLowerCase() === name.toLowerCase()
  );
}

/* --- backup ------------------------------------------------------------- */

exportBtn.addEventListener("click", async () => {
  const backup = { ...serialize(state), exportedAt: new Date().toISOString() };
  const fileName = `fastopy-backup-${formatDateForFile(new Date())}.json`;
  try {
    await saveBackupJson(fileName, JSON.stringify(backup, null, 2));
    showStatus("Backup exported.");
  } catch (error) {
    if (error?.name === "AbortError") return; // the user closed the save dialog
    showStatus("Export failed.", "err");
  }
});

importBtn.addEventListener("click", () => {
  importInput.value = "";
  importInput.click();
});

importInput.addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const imported = normalizeState(JSON.parse(await file.text()));
    const ok = await confirmDialog({
      title: "Replace all snippets?",
      message: `“${file.name}” holds ${imported.fields.length} snippet(s) in ${imported.categories.length} categor(ies).\nImporting replaces everything currently stored.`,
      confirmText: "Import",
      danger: true
    });
    if (!ok) return;

    state = imported;
    expanded.clear();
    persist();
    render();
    showStatus("Import completed.");
  } catch {
    showStatus("Import failed: not a valid Fastopy JSON file.", "err");
  }
});

async function saveBackupJson(fileName, jsonText) {
  if (window.showSaveFilePicker) {
    const handle = await window.showSaveFilePicker({
      suggestedName: fileName,
      types: [{ description: "JSON Files", accept: { "application/json": [".json"] } }]
    });
    const writable = await handle.createWritable();
    await writable.write(jsonText);
    await writable.close();
    return;
  }

  const url = URL.createObjectURL(new Blob([jsonText], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function formatDateForFile(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/* --- dialog + status ---------------------------------------------------- */

let settleDialog = null;

dialogConfirmBtn.addEventListener("click", () => {
  if (dialogInputEl.hidden) return settleDialog?.(true);
  const value = dialogInputEl.value.trim();
  if (!value) {
    dialogInputEl.focus();
    return;
  }
  settleDialog?.(value);
});
dialogCancelBtn.addEventListener("click", () => settleDialog?.(null));
dialogInputEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    dialogConfirmBtn.click();
  }
});
dialogEl.addEventListener("close", () => settleDialog?.(null));

function openDialog({ title, message = "", value = null, confirmText = "Save", danger = false }) {
  const withInput = value !== null;
  dialogTitleEl.textContent = title;
  dialogMessageEl.textContent = message;
  dialogInputEl.hidden = !withInput;
  dialogInputEl.value = withInput ? value : "";
  dialogConfirmBtn.textContent = confirmText;
  dialogConfirmBtn.className = `btn ${danger ? "danger" : "primary"}`;

  return new Promise((resolve) => {
    settleDialog = (result) => {
      settleDialog = null;
      if (dialogEl.open) dialogEl.close();
      resolve(withInput ? result : result === true);
    };
    dialogEl.showModal();
    if (withInput) {
      dialogInputEl.focus();
      dialogInputEl.select();
    } else {
      dialogConfirmBtn.focus();
    }
  });
}

/** Resolves to the trimmed text, or null when cancelled. */
function promptDialog({ title, message = "", value = "", confirmText = "Save" }) {
  return openDialog({ title, message, value, confirmText });
}

/** Resolves to true only when confirmed. */
function confirmDialog({ title, message = "", confirmText = "OK", danger = false }) {
  return openDialog({ title, message, value: null, confirmText, danger });
}

function showStatus(message, type = "ok") {
  statusEl.textContent = message;
  statusEl.className = `status show ${type === "err" ? "err" : "ok"}`;
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    statusEl.className = "status";
  }, 1800);
}
