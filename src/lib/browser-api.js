/**
 * Cross-browser extension API handle.
 *
 * Firefox exposes the promise-based `browser.*` namespace, Chrome and Edge expose
 * `chrome.*` (promise-based too, from MV3 onwards). Everything this extension uses
 * — storage.local, storage.onChanged, runtime.openOptionsPage — is identical in both,
 * so a single alias is enough and no polyfill dependency is needed.
 */
export const api = globalThis.browser ?? globalThis.chrome;

/** Opens the options page, falling back to a plain tab if the API is unavailable. */
export function openOptionsPage() {
  if (api?.runtime?.openOptionsPage) {
    api.runtime.openOptionsPage();
    return;
  }
  window.open(api.runtime.getURL("src/options/options.html"), "_blank");
}
