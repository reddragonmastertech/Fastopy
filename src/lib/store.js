import { api } from "./browser-api.js";

export const STORAGE_KEY = "fastopy_state_v1";
export const SCHEMA_VERSION = 3;
export const DEFAULT_CATEGORY_NAME = "General";

export function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function createCategory(name = DEFAULT_CATEGORY_NAME) {
  return { id: createId(), name };
}

export function createField(categoryId, patch = {}) {
  return { id: createId(), categoryId, subject: "", text: "", pinned: false, ...patch };
}

export function emptyState() {
  const category = createCategory();
  return {
    categories: [category],
    activeCategoryId: category.id,
    fields: [createField(category.id)]
  };
}

function str(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

/**
 * Accepts every shape this project has ever written:
 *   v1 — a flat array of {subject, text}
 *   v2 — {categories, activeCategoryId, fields}
 *   v3 — v2 plus a `pinned` flag per field
 * and always returns a valid v3 state.
 */
export function normalizeState(payload) {
  if (!payload) return emptyState();

  if (Array.isArray(payload)) {
    const category = createCategory();
    return {
      categories: [category],
      activeCategoryId: category.id,
      fields: payload.map((item) =>
        createField(category.id, {
          id: str(item?.id) || createId(),
          subject: str(item?.subject),
          text: str(item?.text)
        })
      )
    };
  }

  const parsed = Array.isArray(payload.categories)
    ? payload.categories.map((category) => ({
        id: str(category?.id) || createId(),
        name: str(category?.name).trim() || "Untitled"
      }))
    : [];
  const categories = parsed.length ? parsed : [createCategory()];
  const validIds = new Set(categories.map((category) => category.id));
  const activeCategoryId = validIds.has(payload.activeCategoryId)
    ? payload.activeCategoryId
    : categories[0].id;

  const source = Array.isArray(payload.fields) ? payload.fields : [];
  const fields = source.map((item) =>
    createField(validIds.has(item?.categoryId) ? item.categoryId : activeCategoryId, {
      id: str(item?.id) || createId(),
      subject: str(item?.subject),
      text: str(item?.text),
      pinned: item?.pinned === true
    })
  );

  return { categories, activeCategoryId, fields };
}

/** Strips runtime-only keys (such as collapse state) before persisting. */
export function serialize(state) {
  return {
    version: SCHEMA_VERSION,
    categories: state.categories.map((category) => ({ id: category.id, name: category.name })),
    activeCategoryId: state.activeCategoryId,
    fields: state.fields.map((field) => ({
      id: field.id,
      categoryId: field.categoryId,
      subject: field.subject || "",
      text: field.text || "",
      pinned: field.pinned === true
    }))
  };
}

export async function loadState() {
  try {
    const stored = await api.storage.local.get(STORAGE_KEY);
    const raw = stored && stored[STORAGE_KEY];
    return raw ? normalizeState(raw) : emptyState();
  } catch {
    return emptyState();
  }
}

export async function saveState(state) {
  const payload = serialize(state);
  await api.storage.local.set({ [STORAGE_KEY]: payload });
  return payload;
}

/** Notifies on writes from any other extension page. Returns an unsubscribe function. */
export function subscribe(onChange) {
  const listener = (changes, areaName) => {
    if (areaName !== "local" || !changes[STORAGE_KEY]) return;
    onChange(normalizeState(changes[STORAGE_KEY].newValue), changes[STORAGE_KEY].newValue);
  };
  api.storage.onChanged.addListener(listener);
  return () => api.storage.onChanged.removeListener(listener);
}

export function pinnedFields(state) {
  return state.fields.filter((field) => field.pinned === true);
}

export function categoryName(state, categoryId) {
  const match = state.categories.find((category) => category.id === categoryId);
  return match ? match.name : DEFAULT_CATEGORY_NAME;
}

/** Short human label for a snippet: the subject, or the first line of its text. */
export function fieldLabel(field) {
  const subject = (field.subject || "").trim();
  if (subject) return subject;
  const firstLine = (field.text || "").trim().split("\n")[0].trim();
  if (!firstLine) return "Untitled snippet";
  return firstLine.length > 42 ? `${firstLine.slice(0, 42)}…` : firstLine;
}

/** Single-line preview of the snippet body. */
export function fieldPreview(field, max = 90) {
  const flat = (field.text || "").replace(/\s+/g, " ").trim();
  if (!flat) return "Empty snippet";
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}
