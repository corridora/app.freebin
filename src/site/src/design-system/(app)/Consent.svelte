<script lang="ts">
  import { appPath } from "@/mount-path.js";
  import { invalidateAll } from "@/src/lib/browser";
  import "./styles/Consent.css";
  let { data = {}, form }: any = $props();
  let descriptions: Record<string, string> = $derived({
    "bins:read": "View your bins and request counts",
    "requests:read": "Inspect captured requests, headers, and bodies",
    "replay:write": "Replay captured requests to allowed HTTPS destinations",
  });
</script>

<svelte:head>
  <title>{"Authorize MCP client | freebin.org"}</title>
</svelte:head>
<div data-view="Consent">
  <main>
    <p class="eyebrow">{"MCP AUTHORIZATION"}</p>
    <h1>{"Connect to Freebin"}</h1>
    {#if data.error}
      <div role="alert" class="error">
        {data.error}
      </div>
    {:else}
      {" "}
      {#if !data.user}
        <p>
          {"Sign in to review access requested by "}
          <strong>{data.client?.name}</strong>
          {"."}
        </p>
        <a
          href={appPath(
            `/account?returnTo=${encodeURIComponent(data.returnTo || "/oauth/authorize")}`,
          )}
          class="primary"
        >
          {"Sign in to continue"}
        </a>
      {:else}
        <p>
          <strong>{data.client?.name}</strong>
          {" is requesting access to "}
          <strong>{data.user.email}</strong>
          {"."}
        </p>
        <ul>
          {#each data.scopes || [] as scope, _index0}
            <li>{descriptions[scope] || scope}</li>
          {/each}
        </ul>
        <p class="note">
          {"Freebin issues a revocable, short-lived access token. Your account API keys are never shared with the client."}
        </p>
        {#if form?.error}
          <div role="alert" class="error">
            {form.error}
          </div>
        {/if}
        <form method="POST">
          <button name="decision" value="allow">
            {"Allow access"}
          </button>
          <button name="decision" value="deny" class="secondary">
            {"Deny"}
          </button>
        </form>
      {/if}{" "}
    {/if}
  </main>
</div>
