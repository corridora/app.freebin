<script lang="ts">
  import ButtonGroup from '@corridora/design-system/components/ButtonGroup.svelte';
  import StatusBadge from '@corridora/design-system/components/StatusBadge.svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import type { FreebinInteraction } from '../../../freebinClient';

  let { initialInteractions, binUrl, initialError, requestRefresh }: {
    initialInteractions: FreebinInteraction[];
    binUrl: string;
    initialError?: string;
    requestRefresh: () => void;
  } = $props();

  let refreshedInteractions = $state<FreebinInteraction[] | null>(null);
  let refreshStatus = $state<string | null>(null);
  let refreshError = $state<string | null>(null);
  let refreshing = $state(false);
  let search = $state('');
  let method = $state('');
  const expanded = new SvelteSet<string>();
  const interactions = $derived(refreshedInteractions ?? initialInteractions);
  const methods = $derived([...new Set(interactions.map(methodName))].sort());
  const needle = $derived(search.trim().toLowerCase());
  const filtered = $derived(withRowKeys(interactions).filter(({ item }) =>
    (!method || methodName(item) === method) &&
    (!needle || JSON.stringify(item).toLowerCase().includes(needle)),
  ));
  const visibleError = $derived(refreshError ?? (refreshStatus === null ? initialError : undefined));

  function withRowKeys(items: FreebinInteraction[]) {
    const occurrences = new Map<string, number>();
    return items.map((item) => {
      const id = item.id ?? '';
      const occurrence = occurrences.get(id) ?? 0;
      occurrences.set(id, occurrence + 1);
      return { item, key: JSON.stringify([id, occurrence]) };
    });
  }

  function methodName(item: FreebinInteraction) {
    return String(item.method || 'UNKNOWN').toUpperCase();
  }

  function tone(method: string) {
    if (method === 'POST') return 'good';
    if (method === 'DELETE') return 'critical';
    if (method === 'PUT' || method === 'PATCH') return 'warning';
    return 'neutral';
  }

  function showDate(value: string | undefined) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
  }

  function refresh() {
    if (refreshing) return;
    refreshing = true;
    refreshError = null;
    refreshStatus = 'Fetching latest requests…';
    requestRefresh();
  }

  function receiveMessage(event: MessageEvent<unknown>) {
    const message = event.data;
    if (!message || typeof message !== 'object' || !('type' in message)) return;
    if (message.type === 'requests' && 'interactions' in message && Array.isArray(message.interactions)) {
      const incoming: FreebinInteraction[] = message.interactions.filter(
        (item: unknown): item is FreebinInteraction => !!item && typeof item === 'object',
      );
      refreshedInteractions = incoming;
      if (!incoming.some((item) => methodName(item) === method)) method = '';
      const currentKeys = new Set(withRowKeys(incoming).map(({ key }) => key));
      for (const key of expanded) if (!currentKeys.has(key)) expanded.delete(key);
      refreshError = null;
      refreshStatus = `Updated ${new Date().toLocaleTimeString()} · ${incoming.length} requests`;
    } else if (message.type === 'refreshError' && 'message' in message) {
      refreshError = `Refresh failed: ${String(message.message || 'Unknown error')}`;
      refreshStatus = '';
    } else {
      return;
    }
    refreshing = false;
  }

  function toggle(key: string) {
    if (expanded.has(key)) expanded.delete(key);
    else expanded.add(key);
  }
</script>

<svelte:window onmessage={receiveMessage} />

<header class="site-header">
    <div class="brand-bar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M7.5 3h9A4.5 4.5 0 0 1 21 7.5v7a4.5 4.5 0 0 1-4.5 4.5H11l-4.5 3v-3A4.5 4.5 0 0 1 3 14.62" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M1.75 10.5h8.5m-3-3 3 3-3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="15.5" cy="10.5" r="2.25" stroke="currentColor" stroke-width="1.8" />
            <circle cx="15.5" cy="10.5" r=".7" fill="currentColor" />
          </svg>
        </span>
        freebin.org
      </div>
      <span class="context">VS Code inspector</span>
    </div>
</header>

<main class="inspector">
  <div class="endpoint">
    <span class="endpoint-label">Bin URL</span>
    <a class="url" href={binUrl} target="_blank" rel="noopener noreferrer">{binUrl}</a>
  </div>
  <div class="inspector-heading">
    <h1>Captured requests <span class="request-count">({filtered.length}{filtered.length === interactions.length ? '' : ` of ${interactions.length}`})</span></h1>
    <ButtonGroup label="Request actions" compact>
      <button class="refresh" id="refresh" type="button" disabled={refreshing} onclick={refresh}>
        {refreshing ? 'Refreshing…' : 'Refresh'}
      </button>
    </ButtonGroup>
  </div>
  <p class="refresh-status" class:error={!!visibleError} role="status">{visibleError ?? refreshStatus ?? ''}</p>
  <div class="filters">
    <input id="search" type="search" aria-label="Search requests" placeholder="Search path, headers, query, or body" bind:value={search} />
    <select id="method" aria-label="Filter by method" bind:value={method}>
      <option value="">All methods</option>
      {#each methods as option (option)}<option value={option}>{option}</option>{/each}
    </select>
  </div>

  {#snippet block(title: string, value: unknown)}
    <section class:body={title === 'Body'}>
      <h3>{title}</h3>
      <pre>{typeof value === 'string' ? value || '(empty)' : JSON.stringify(value ?? {}, null, 2)}</pre>
    </section>
  {/snippet}

  <section class="request-list" aria-label="Requests" aria-live="polite" aria-busy={refreshing}>
    {#each filtered as { item, key } (key)}
      {@const isOpen = expanded.has(key)}
      {@const name = methodName(item)}
      <article class="request">
        <button class="request-row" type="button" aria-expanded={isOpen} onclick={() => toggle(key)}>
          <span class="chevron" aria-hidden="true">›</span>
          <span class="method" data-method={name}><StatusBadge label={name} tone={tone(name)} dot={false} /></span>
          <span class="path" title={item.path || '/'}>{item.path || '/'}</span>
          <time>{showDate(item.timestamp)}</time>
        </button>
        {#if isOpen}
          <div class="details">
            {@render block('Headers', item.headers)}
            {@render block('Query', item.query)}
            {@render block('Body', item.body)}
            {@render block('Metadata', {
              contentType: item.contentType,
              remoteAddress: item.remoteAddress,
              sizeBytes: item.sizeBytes,
            })}
          </div>
        {/if}
      </article>
    {:else}
      <p class="empty">No requests match these filters.</p>
    {/each}
  </section>
</main>
