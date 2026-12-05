<script lang="ts">
  import SharedBin from "@design/(app)/SharedBin.svelte";
  let { data } = $props();
</script>

<SharedBin data={data.pageData} />
