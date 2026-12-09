<script lang="ts">
  import { internalPath } from "@/mount-path.js";
  import { page } from "$app/state";
  import { invalidateAll } from "@/src/lib/browser";
  import { onMount } from "svelte";
  import Header from "./Header.svelte";
  import Footer from "./Footer.svelte";
  import Rum from "./Rum.svelte";
  import PrivacyPreferences from "./PrivacyPreferences.svelte";
  import type { Snippet } from "svelte";
  let { layout, children }: { layout: any; children: Snippet } = $props();
  let headerHeight = $state<number>();
  let data = $derived(layout);
  let isHome = $derived(internalPath(page.url.pathname) === "/");
  onMount(() => {
    const refresh = () => {
      void invalidateAll();
    };
    window.addEventListener("freebin:session", refresh);
    return () => window.removeEventListener("freebin:session", refresh);
  });
</script>

<div
  class="freebin-shell"
  style:--freebin-header-height={headerHeight ? `${headerHeight}px` : undefined}
>
  <div class="shell-header" bind:clientHeight={headerHeight}>
    <Header
      user={data?.headerUser}
      bins={data?.headerBins || []}
      organizations={data?.headerOrganizations || []}
      {isHome}
    />
  </div>
  <div id="page-content">{@render children()}</div>
  <Footer
    appVersion={data?.appVersion}
    appVersionUrl={data?.appVersionUrl}
  />
</div>
<Rum></Rum>
<PrivacyPreferences></PrivacyPreferences>

<style>
  .shell-header { position: sticky; top: 0; z-index: 10; }
</style>
