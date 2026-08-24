# Fastopy

A browser extension for click-to-copy text snippets.

- **Popup** (toolbar icon) — your pinned snippets as a compact list. Click one, or press `1`–`9`, and the text is on the clipboard ready to paste.
- **Options page** — the full manager: categories, snippets, editing, JSON import/export, and the ★ button that decides what shows up in the popup.

Manifest V3, no build step, no dependencies. Works in Chrome, Edge and Firefox.

## Layout

```
manifest.json          MV3 manifest (shared by all three browsers)
icons/                 16 / 32 / 48 / 128 px action + store icons
src/
  lib/
    browser-api.js     chrome.* vs browser.* alias
    store.js           state schema, storage.local read/write, migration, helpers
    clipboard.js       clipboard write with an execCommand fallback
    icons.js           inline SVG icon set
  styles/theme.css     shared tokens, resets, animations (light + dark)
  popup/               popup.html / .css / .js
  options/             options.html / .css / .js
legacy/index.html      the original standalone page, kept only to export old data
```

## Loading it locally

| Browser | Steps |
| --- | --- |
| Chrome | `chrome://extensions` → enable **Developer mode** → **Load unpacked** → pick this folder |
| Edge | `edge://extensions` → enable **Developer mode** → **Load unpacked** → pick this folder |
| Firefox | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → pick `manifest.json` |

Firefox unloads temporary add-ons when it closes; reload it the same way next session.

## Data

Everything lives in `storage.local` under the key `fastopy_state_v1`:

```jsonc
{
  "version": 3,
  "categories": [{ "id": "…", "name": "General" }],
  "activeCategoryId": "…",
  "fields": [{ "id": "…", "categoryId": "…", "subject": "", "text": "", "pinned": false }]
}
```

Import accepts every earlier shape too — the flat array from the very first version and
the v2 `{categories, fields}` export — so old backups still load.

### Bringing over data from the standalone page

The old page kept its snippets in `localStorage`, which the extension cannot read.
Open `legacy/index.html` in the browser you used before, click **Export JSON**, then
**Import JSON** on the extension's options page.
