<script lang="ts">
  import Account from "@design/(app)/Account.svelte";
  let { data } = $props();
</script>

<Account data={data.pageData} management />
