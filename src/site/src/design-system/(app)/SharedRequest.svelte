<script lang="ts">
  import { invalidateAll } from "@/src/lib/browser";
  import "./styles/SharedRequest.css";
  import RequestBody from "./RequestBody.svelte";
  let { data = {}, form }: any = $props();
  let item = $derived(data.item);
</script>

<svelte:head>
  <title>
    {item.method}
    {item.path}
    {" (Shared) | freebin.org"}
  </title>
</svelte:head>
<div data-view="SharedRequest">
  <div class="shared">
    <main>
      <p class="eyebrow">
        {"SHARED REQUEST · "}
        {item.binName}
      </p>
      <div class="title">
        <b>{item.method}</b>
        <h1>{item.path}</h1>
      </div>
      <time>{new Date(item.timestamp).toLocaleString()}</time>
      <h2>{"Headers"}</h2>
      <pre>{JSON.stringify(item.headers, null, 2)}</pre>
      <h2>{"Query parameters"}</h2>
      <pre>{JSON.stringify(item.query, null, 2)}</pre>
      <RequestBody body={item.body} headers={item.headers}></RequestBody>
    </main>
  </div>
</div>
