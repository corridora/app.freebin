<script lang="ts">
  import Demo from "@design/(app)/Demo.svelte";
  let { data } = $props();
</script>

<Demo data={data.pageData} />
