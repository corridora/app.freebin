const DEFAULT_INGEST = "https://ingest.corridora.ai";
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9a-z-]+$/;

/** OTLP environment headers use comma-separated, percent-encoded name=value pairs. */
export function otelHeaders(value = "") {
  const headers = {};
  if (!value.trim()) return headers;
  for (const pair of value.split(",")) {
    const separator = pair.indexOf("=");
    if (separator < 1) throw new Error("Invalid OTEL_EXPORTER_OTLP_HEADERS");
    let name, content;
    try {
      name = decodeURIComponent(pair.slice(0, separator).trim()).toLowerCase();
      content = decodeURIComponent(pair.slice(separator + 1).trim());
    } catch {
      throw new Error("Invalid OTEL_EXPORTER_OTLP_HEADERS");
    }
    if (
      !HEADER_NAME.test(name) ||
      !content ||
      /[\r\n\0]/.test(content) ||
      Object.hasOwn(headers, name)
    ) {
      throw new Error("Invalid OTEL_EXPORTER_OTLP_HEADERS");
    }
    Object.defineProperty(headers, name, {
      value: content,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return headers;
}

export function otelServiceName(env = {}) {
  return env.OTEL_SERVICE_NAME?.trim() || "freebin";
}

export function otelConfig(env = {}) {
  if (!env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()) return null;
  const headers = otelHeaders(env.OTEL_EXPORTER_OTLP_HEADERS || "");
  if (!headers["x-corridora-key"] && env.OTEL_SERVER_KEY?.trim()) {
    headers["x-corridora-key"] = env.OTEL_SERVER_KEY.trim();
  }
  if (!Object.keys(headers).length) return null;
  let endpoint;
  try {
    endpoint = new URL(env.OTEL_EXPORTER_OTLP_ENDPOINT.trim());
  } catch {
    throw new Error("Invalid OTEL_EXPORTER_OTLP_ENDPOINT");
  }
  if (
    !["https:", "http:"].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash
  ) {
    throw new Error("Invalid OTEL_EXPORTER_OTLP_ENDPOINT");
  }
  return {
    endpoint: endpoint.href,
    headers,
    serviceName: otelServiceName(env),
  };
}

function browserUrl(value, relative = false) {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  if (relative && /^\/(?!\/)/.test(text) && !/[\\\s]/.test(text)) return text;
  try {
    const url = new URL(text);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (url.protocol === "https:" ||
      (url.protocol === "http:" && loopback)) &&
      !url.username &&
      !url.password &&
      !url.hash
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function scriptAttributes(value) {
  const match = /^\s*<script\b([^>]*)>\s*<\/script>\s*$/i.exec(value);
  if (!match) return null;
  const attributes = new Map();
  let rest = match[1];
  while (rest.trim()) {
    const attribute =
      /^\s+([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>"'=]+)))?/.exec(
        rest,
      );
    if (!attribute) return null;
    const name = attribute[1].toLowerCase();
    if (attributes.has(name)) return null;
    attributes.set(name, attribute[2] ?? attribute[3] ?? attribute[4] ?? "");
    rest = rest.slice(attribute[0].length);
  }
  return attributes;
}

/** Extract only the configuration we use; never render supplied script HTML. */
export function rumConfig(env = {}) {
  const fallback = {
    rumScriptUrl: null,
    rumAppName: env.RUM_APP_NAME?.trim() || "freebin-web",
    rumEndpoint: DEFAULT_INGEST,
    rumConsent: "pending",
  };
  if (env.RUM_SCRIPT_TAG?.trim()) {
    const attributes = scriptAttributes(env.RUM_SCRIPT_TAG);
    if (!attributes) return fallback;
    const script = browserUrl(attributes.get("src"), true);
    const endpoint = browserUrl(
      attributes.get("data-endpoint") || DEFAULT_INGEST,
    );
    if (!script || !endpoint) return fallback;
    const consent = attributes.get("data-consent");
    return {
      rumScriptUrl: script,
      rumAppName: attributes.get("data-service")?.trim() || fallback.rumAppName,
      rumEndpoint: endpoint
        .replace(/\/$/, "")
        .replace(/\/v1\/(?:traces|metrics|logs)$/, ""),
      rumConsent:
        consent === "granted" || consent === "denied" ? consent : "pending",
    };
  }
  return { ...fallback, rumScriptUrl: browserUrl(env.RUM_SCRIPT_URL, true) };
}
