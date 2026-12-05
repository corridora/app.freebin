export const BASE_PATH = process.env.FREEBIN_BASE_PATH || "";

/** @param {string} path @param {string} [base] */
export function appPath(path, base = BASE_PATH) {
  if (
    !base ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path === base ||
    path.startsWith(`${base}/`) ||
    path.startsWith(`${base}?`) ||
    path.startsWith(`${base}#`)
  )
    return path;
  return `${base}${path}`;
}

/** @param {string} path @param {string} [base] */
export function internalPath(path, base = BASE_PATH) {
  return base && path === base
    ? "/"
    : base && path.startsWith(`${base}/`)
      ? path.slice(base.length)
      : path;
}

/** @param {RequestInfo | URL} input @param {RequestInit} [init] */
export function appFetch(input, init) {
  return globalThis.fetch(
    typeof input === "string" ? appPath(input) : input,
    init,
  );
}

/** @param {string} url @param {EventSourceInit} [options] */
export function appEventSource(url, options) {
  return new EventSource(appPath(url), options);
}
