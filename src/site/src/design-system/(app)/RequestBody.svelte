<script lang="ts">
  import { invalidateAll } from "@/src/lib/browser";
  import "./styles/RequestBody.css";
  let {
    data = {},
    user = null,
    bins = [],
    appVersion,
    body,
    headers = {},
    form,
    readOnly = false,
  }: any = $props();
  let compressedBodyPrefix = $derived("freebin:base64:");
  let decompressed = $state<string | null>(null);
  function setDecompressed(
    value:
      | typeof decompressed
      | ((previous: typeof decompressed) => typeof decompressed),
  ) {
    decompressed = typeof value === "function" ? value(decompressed) : value;
  }
  let error = $state("");
  function setError(
    value: typeof error | ((previous: typeof error) => typeof error),
  ) {
    error = typeof value === "function" ? value(error) : value;
  }
  let loading = $state(false);
  function setLoading(
    value: typeof loading | ((previous: typeof loading) => typeof loading),
  ) {
    loading = typeof value === "function" ? value(loading) : value;
  }
  let showingDecompressed = $state(false);
  function setShowingDecompressed(
    value:
      | typeof showingDecompressed
      | ((previous: typeof showingDecompressed) => typeof showingDecompressed),
  ) {
    showingDecompressed =
      typeof value === "function" ? value(showingDecompressed) : value;
  }
  let copied = $state(false);
  function setCopied(
    value: typeof copied | ((previous: typeof copied) => typeof copied),
  ) {
    copied = typeof value === "function" ? value(copied) : value;
  }
  let contentEncoding = $derived(
    String(
      headers["content-encoding"] || headers["Content-Encoding"] || "",
    ).toLowerCase(),
  );
  let isGzip = $derived(
    contentEncoding
      .split(",")
      .map((value) => value.trim())
      .includes("gzip"),
  );
  let displayedBody = $derived(
    showingDecompressed && decompressed !== null ? decompressed : body || "",
  );
  function formatBody(value: string) {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  async function showDecompressed() {
    if (readOnly) return;
    if (decompressed !== null) {
      setShowingDecompressed(true);
      return;
    }
    setError("");
    if (!body?.startsWith(compressedBodyPrefix)) {
      setError(
        "This compressed request was captured before lossless compressed-body storage was enabled.",
      );
      return;
    }
    setLoading(true);
    try {
      const encoded = body.slice(compressedBodyPrefix.length);
      const binary = atob(encoded);
      const bytes = Uint8Array.from(binary, (character) =>
        character.charCodeAt(0),
      );
      const stream = new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      setDecompressed(formatBody(await new Response(stream).text()));
      setShowingDecompressed(true);
    } catch {
      setError("Unable to decompress this gzip request body.");
    } finally {
      setLoading(false);
    }
  }
  async function copyBody() {
    if (readOnly) return;
    if (!displayedBody) return;
    await navigator.clipboard.writeText(displayedBody);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }
</script>

<div data-view="RequestBody">
  <div class="body-heading">
    <h2>{"Body"}</h2>
    <div class="body-actions">
      {#if isGzip}
        {#if showingDecompressed}
          <button
            disabled={readOnly}
            type="button"
            onclick={() => setShowingDecompressed(false)}
          >
            {"Show compressed"}
          </button>
        {:else}
          <button
            type="button"
            onclick={showDecompressed}
            disabled={readOnly || loading}
          >
            {loading ? "Decompressing…" : "Show decompressed"}
          </button>
        {/if}
      {/if}
      <button
        type="button"
        onclick={copyBody}
        disabled={readOnly || !displayedBody}
        aria-label="Copy request body"
      >
        {copied ? "Copied!" : "Copy body"}
      </button>
    </div>
  </div>
  {#if error}
    <p role="alert" class="body-error">
      {error}
    </p>
  {/if}
  <pre>{displayedBody || "(empty)"}</pre>
</div>
