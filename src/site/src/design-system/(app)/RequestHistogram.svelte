<script lang="ts">
  import { styleText } from "@/src/lib/style";
  import { buildRequestHistogram } from "./request-histogram";
  import "./styles/RequestHistogram.css";
  function dateTime(timestamp: number) {
    return new Date(timestamp).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
  }
  let {
    requests,
    loading,
    error,
  }: {
    requests: readonly { timestamp: string }[];
    loading: boolean;
    error: string;
  } = $props();
  let histogram = $derived((() => buildRequestHistogram(requests))());
  let selectedIndex = $state<number | null>(null);
  function setSelectedIndex(
    value:
      | typeof selectedIndex
      | ((previous: typeof selectedIndex) => typeof selectedIndex),
  ) {
    selectedIndex = typeof value === "function" ? value(selectedIndex) : value;
  }
  let activeIndex = $derived(
    histogram ? Math.min(selectedIndex ?? 0, histogram.buckets.length - 1) : 0,
  );
  let selected = $derived(
    selectedIndex === null ? null : histogram?.buckets[activeIndex],
  );
  function moveBucket(
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    index: number,
  ) {
    if (!histogram) return;
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
        next = Math.max(0, index - 1);
        break;
      case "ArrowRight":
        next = Math.min(histogram.buckets.length - 1, index + 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = histogram.buckets.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>("button")
      [next]?.focus();
  }
  let peak = $derived(
    Math.max(...(histogram?.buckets.map((bucket) => bucket.count) ?? [1])),
  );
  let middle = $derived(Math.floor(peak / 2));
  let minutes = $derived((histogram?.bucketMs ?? 0) / 60_000);
  let first = $derived(histogram?.buckets[0]?.start ?? 0);
  let last = $derived(histogram?.buckets.at(-1)?.end ?? 0);
</script>

{#if loading}
  <p class="empty">{"Loading request histogram…"}</p>
{:else if error}
  <p class="empty error">{error}</p>
{:else if !histogram}
  <section class="request-histogram histogram-empty">
    <p>
      {"No captured requests yet. The histogram will appear when requests arrive."}
    </p>
  </section>
{:else}
  <section class="request-histogram" aria-label="Request histogram">
    <div class="histogram-summary">
      <strong
        >{`${histogram.total.toLocaleString()} request${histogram.total === 1 ? "" : "s"}`}</strong
      >
      <span
        >{`${histogram.buckets.length} bucket${histogram.buckets.length === 1 ? "" : "s"} · ${minutes.toLocaleString()} minute${minutes === 1 ? "" : "s"} per bucket`}</span
      >
    </div>
    <p class="histogram-range">
      {`${dateTime(histogram.earliest)} – ${dateTime(histogram.latest)}`}
    </p>
    <p class="histogram-help">
      {"All retained requests, grouped by capture time. Hover or select a bucket for details; use the arrow keys to move between buckets."}
    </p>
    <div class="histogram-axis-title">{"Requests"}</div>
    <div class="histogram-chart">
      <div class="histogram-y-axis" aria-hidden="true">
        <span class="histogram-y-max">{peak}</span>
        {#if middle > 0}
          <span style={styleText({ bottom: `${(middle / peak) * 100}%` })}>
            {middle}
          </span>
        {/if}
        <span class="histogram-y-zero">{"0"}</span>
      </div>
      <div class="histogram-plot">
        <div class="histogram-grid-line histogram-grid-top"></div>
        {#if middle > 0}
          <div
            class="histogram-grid-line"
            style={styleText({ bottom: `${(middle / peak) * 100}%` })}
          ></div>
        {/if}
        <div
          class="histogram-bars"
          role="group"
          aria-label="Request counts by time bucket"
          style={styleText({
            gridTemplateColumns: `repeat(${histogram.buckets.length}, minmax(0, 1fr))`,
          })}
        >
          {#each histogram.buckets as bucket, index}
            {@const label = `${dateTime(bucket.start)} to ${dateTime(bucket.end)} (end exclusive): ${bucket.count} request${bucket.count === 1 ? "" : "s"}`}
            <button
              type="button"
              class={selected && index === activeIndex
                ? "histogram-bucket selected"
                : "histogram-bucket"}
              aria-label={label}
              title={label}
              tabindex={index === activeIndex ? 0 : -1}
              onmouseenter={() => setSelectedIndex(index)}
              onfocus={() => setSelectedIndex(index)}
              onclick={() => setSelectedIndex(index)}
              onkeydown={(event) => moveBucket(event, index)}
            >
              <span
                style={styleText({ height: `${(bucket.count / peak) * 100}%` })}
              ></span>
            </button>
          {/each}
        </div>
      </div>
      <div class="histogram-x-axis" aria-hidden="true">
        <span>{dateTime(first)}</span>
        <span>{dateTime(last)}</span>
      </div>
    </div>
    <div class="histogram-detail">
      {#if selected}
        <strong
          >{`${selected.count.toLocaleString()} request${selected.count === 1 ? "" : "s"}`}</strong
        >
        <span
          >{`${dateTime(selected.start)} – ${dateTime(selected.end)} (end exclusive)`}</span
        >
      {:else}
        <span>
          {"Select a bucket to see its time range and request count."}
        </span>
      {/if}
    </div>
  </section>
{/if}
