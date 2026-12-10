<script lang="ts">
  let { dataCapMb, requestsPerSecond }: {
    dataCapMb: number;
    requestsPerSecond: number;
  } = $props();
</script>

<svelte:head>
  <title>Pricing · Freebin</title>
  <meta name="description" content={`Freebin is free, with a ${dataCapMb} MB data cap and ${requestsPerSecond} requests per second.`} />
</svelte:head>

<main class="pricing" data-view="Pricing" aria-labelledby="pricing-title">
  <div class="pricing-content">
    <h1 id="pricing-title">Free</h1>
    <p>{dataCapMb} MB data cap and {requestsPerSecond} {requestsPerSecond === 1 ? "request" : "requests"} per second</p>
  </div>
</main>

<style>
  .pricing {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    min-height: calc(100dvh - var(--freebin-header-height, var(--marketing-header-height)));
    padding: var(--space-8) var(--marketing-gutter);
    text-align: center;
  }
  .pricing-content {
    display: grid;
    justify-items: center;
    gap: var(--space-8);
    max-width: 44rem;
  }
  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(4rem, 12vw, 8rem);
    font-weight: var(--display-weight);
    line-height: 1.15;
    letter-spacing: var(--display-track);
    text-decoration: underline var(--signal);
    text-decoration-thickness: 0.08em;
    text-underline-offset: 0.16em;
    text-decoration-skip-ink: none;
  }
  p {
    margin: 0;
    font-size: clamp(1.125rem, 2.5vw, 1.5rem);
    line-height: var(--line-height-ui);
    text-wrap: balance;
  }
</style>
