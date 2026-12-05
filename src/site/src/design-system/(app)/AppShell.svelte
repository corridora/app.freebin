<script lang="ts">
  import { internalPath } from "@/mount-path.js";
  import { page } from "$app/state";
  import { invalidateAll } from "@/src/lib/browser";
  import { onMount } from "svelte";
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import Header from "./Header.svelte";
  import Footer from "./Footer.svelte";
  import Rum from "./Rum.svelte";
  import PrivacyPreferences from "./PrivacyPreferences.svelte";
  import type { Snippet } from "svelte";
  let { layout, children }: { layout: any; children: Snippet } = $props();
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

<Header
  user={data?.headerUser}
  bins={data?.headerBins || []}
  organizations={data?.headerOrganizations || []}
  {isHome}
></Header>
<div id="page-content">{@render children()}</div>
<Footer
  {isHome}
  appVersion={data?.appVersion}
  appVersionUrl={data?.appVersionUrl}
></Footer>
<Rum></Rum>
<PrivacyPreferences></PrivacyPreferences>
