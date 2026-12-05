<script lang="ts">
  import { invalidateAll } from "@/src/lib/browser";
  import "./styles/SharedBin.css";
  let { data = {}, form }: any = $props();
  let expanded = $state<string | null>(null);
  function setExpanded(
    value: typeof expanded | ((previous: typeof expanded) => typeof expanded),
  ) {
    expanded = typeof value === "function" ? value(expanded) : value;
  }
</script>

<svelte:head>
  <title>
    {data.bin.name}
    {" (Shared) | freebin.org"}
  </title>
</svelte:head>
<div data-view="SharedBin">
  <div class="shared">
    <header>
      <p>{"SHARED BIN"}</p>
      <h1>{data.bin.name}</h1>
      <span>
        {data.interactions.length}
        {" captured requests"}
      </span>
    </header>
    <main>
      {#each data.interactions as item, _index0}
        <article>
          <button
            aria-expanded={expanded === item.id}
            onclick={() => setExpanded(expanded === item.id ? null : item.id)}
          >
            <b>{item.method}</b>
            <code>{item.path}</code>
            <time>{new Date(item.timestamp).toLocaleString()}</time>
          </button>
          {#if expanded === item.id}
            <div class="details">
              <h2>{"Headers"}</h2>
              <pre>{JSON.stringify(item.headers, null, 2)}</pre>
              <h2>{"Query"}</h2>
              <pre>{JSON.stringify(item.query, null, 2)}</pre>
              <h2>{"Body"}</h2>
              <pre>{item.body || "(empty)"}</pre>
            </div>
          {/if}
        </article>
      {/each}
    </main>
  </div>
</div>
