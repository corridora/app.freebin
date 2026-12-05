<script lang="ts">
  import AppShell from "@design/(app)/AppShell.svelte";
  import "@design/(app)/styles/globals.css";
  let { data, children } = $props();
</script>

<AppShell layout={data.layout}>
  {@render children()}
</AppShell>
