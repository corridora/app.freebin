<script lang="ts">
  import type { Snippet } from 'svelte';
  let {
    id,
    eyebrow,
    title,
    description,
    sunken = false,
    columns = false,
    children,
  }: {
    id: string;
    eyebrow?: string;
    title: string;
    description?: string;
    sunken?: boolean;
    columns?: boolean;
    children: Snippet;
  } = $props();
</script>

<section
  {id}
  class="product-section"
  data-sunken={sunken || undefined}
  aria-labelledby={`${id}-title`}
>
  <div class={`product-inner${columns ? " product-columns" : ""}`}>
    <header
      class="product-section-heading"
      data-split={(!!description && !columns) || undefined}
    >
      <div>
        {#if eyebrow}
          <p class="product-eyebrow">{eyebrow}</p>
        {/if}
        <h2 id={`${id}-title`}>{title}</h2>
      </div>
      {#if description}
        <p class="product-description">{description}</p>
      {/if}
      {#if columns}
        <a class="product-text-link" href="https://corridora.ai/">
          Explore Corridora <span aria-hidden="true">→</span>
        </a>
      {/if}
    </header>
    {@render children()}
  </div>
</section>
