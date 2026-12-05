<script lang="ts">
  import { onMount } from "svelte";
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import { analyticsConsent } from "./analytics-consent";
  import { connectRumConsent, type RumConfig } from "./rum-consent";

  onMount(() => {
    const request = new AbortController();
    let disconnect: (() => void) | undefined;
    let disposed = false;
    fetch("/api/config", { signal: request.signal })
      .then((response) => {
        if (!response.ok)
          throw new Error("Unable to load analytics configuration");
        return response.json() as Promise<RumConfig>;
      })
      .then((config) => {
        if (!disposed)
          disconnect = connectRumConsent(config, analyticsConsent());
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      request.abort();
      disconnect?.();
    };
  });
</script>
