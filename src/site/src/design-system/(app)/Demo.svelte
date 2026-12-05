<script lang="ts">
  import Button from "@corridora/design-system/components/Button.svelte";
  import { onMount } from "svelte";
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import { fetchJSON } from "@/src/lib/browser";
  import Inspector from "./Inspector.svelte";
  import "./styles/Demo.css";
  const sampleMethods = ["POST", "GET", "DELETE", "PATCH", "OPTIONS"];
  let { data = {} }: any = $props();
  let snapshot = $state<any>();
  let ready = $state(false);
  async function refreshSnapshot() {
    snapshot = await fetchJSON("/api/ui/page?path=%2Fdemo");
  }
  onMount(() => {
    void refreshSnapshot()
      .catch(() => {})
      .finally(() => {
        ready = true;
      });
    const timer = setInterval(
      () => void refreshSnapshot().catch(() => {}),
      5000,
    );
    return () => clearInterval(timer);
  });
  let current = $derived(snapshot || data);
  let sendingMethod = $state<string | null>(null);
  function setSendingMethod(
    value:
      | typeof sendingMethod
      | ((previous: typeof sendingMethod) => typeof sendingMethod),
  ) {
    sendingMethod = typeof value === "function" ? value(sendingMethod) : value;
  }
  let sampleResult = $state<{
    message: string;
    error: boolean;
  } | null>(null);
  function setSampleResult(
    value:
      | typeof sampleResult
      | ((previous: typeof sampleResult) => typeof sampleResult),
  ) {
    sampleResult = typeof value === "function" ? value(sampleResult) : value;
  }
  async function sendSample(method: string) {
    if (sendingMethod || !current.demoApiKey) return;
    setSendingMethod(method);
    const hasBody = method === "POST" || method === "PATCH";
    try {
      const response = await fetch(
        `/b/${encodeURIComponent(current.id)}/sample/${method.toLowerCase()}`,
        {
          method,
          headers: {
            authorization: `Bearer ${current.demoApiKey}`,
            ...(hasBody ? { "content-type": "application/json" } : {}),
          },
          body: hasBody
            ? JSON.stringify({
                method,
                message: `Hello from the ${method} demo`,
              })
            : undefined,
        },
      );
      const captured = response.headers.get("x-freebin-captured") === "true";
      setSampleResult({
        message: captured
          ? `${method} captured — ${response.status} ${response.statusText}`
          : `${method} failed — ${response.status} ${(await response.text()).slice(0, 500)}`,
        error: !captured,
      });
      if (captured) await refreshSnapshot().catch(() => undefined);
    } catch {
      setSampleResult({
        message: `${method} failed — could not reach the demo endpoint`,
        error: true,
      });
    } finally {
      setSendingMethod(null);
    }
  }
</script>

<div data-view="Demo">
  <section aria-labelledby="sample-requests-title" class="sample-requests">
    <div>
      <p class="eyebrow">TRY IT NOW</p>
      <h2 id="sample-requests-title">Send a sample request.</h2>
      <p>
        Choose a method to send example data to <code>{current.id}</code>.
        Captured requests appear in the public history below. The demo’s shared
        rate limit applies.
      </p>
      {#if current.demoApiKey}
        <p>
          Public demo authorization:{" "}
          <code>Bearer {current.demoApiKey}</code>
        </p>
      {/if}
    </div>
    <div
      class="sample-actions"
      aria-label="Sample request methods"
      aria-busy={sendingMethod !== null}
    >
      {#each sampleMethods as method}
        <Button
          type="button"
          disabled={!ready || sendingMethod !== null || !current.demoApiKey}
          onclick={() => sendSample(method)}
          aria-label={`Send ${method} sample request`}
        >
          {method}
        </Button>
      {/each}
    </div>
    <p
      role="status"
      class={`sample-result${!sendingMethod && sampleResult?.error ? " error" : ""}`}
    >
      {sendingMethod
        ? `Sending ${sendingMethod} sample request…`
        : sampleResult?.message ||
          (!current.demoApiKey
            ? "The demo endpoint is currently unavailable."
            : "")}
    </p>
  </section>
  <Inspector data={current} readOnly></Inspector>
</div>
