<script lang="ts">
  import CtaBand from '@corridora/design-system/components/CtaBand.svelte';
  import FeatureCard from '@corridora/design-system/components/FeatureCard.svelte';
  import FeatureGrid from '@corridora/design-system/components/FeatureGrid.svelte';
  import FeatureSection from '@corridora/design-system/components/FeatureSection.svelte';
  import MarketingActions from '@corridora/design-system/components/MarketingActions.svelte';
  import MarketingHero from '@corridora/design-system/components/MarketingHero.svelte';
  import MarketingStepList from '@corridora/design-system/components/MarketingStepList.svelte';
  import requestResults from '../../../static/images/request-results.png';

  let {
    primaryLabel = 'Open Freebin', primaryHref = 'https://corridora.ai/freebin',
    demoHref = 'https://corridora.ai/freebin/demo', docsHref = 'https://corridora.ai/freebin/docs',
    landmark = false,
  }: { primaryLabel?: string; primaryHref?: string; demoHref?: string; docsHref?: string; landmark?: boolean } = $props();
  const capabilities = [
    {
      title: "Inspect what arrived.",
      description:
        "Watch requests arrive live. Inspect headers, query parameters, and bodies, then filter by method, path, time, content type, or JSON fields to find the event you need.",
    },
    {
      title: "Replay while you build.",
      description:
        "Replay a captured request with edits, or forward traffic to an allowed destination. The original remains while you debug your integration.",
    },
    {
      title: "Keep it local.",
      description:
        "Install your own instance of Freebin and keep all your data within your infrastructure.",
    },
  ];
  const workflow = [
    {
      title: "Connect an endpoint.",
      description:
        "Create a bin and an account API key. Point your webhook sender or development client at the bin’s capture URL.",
    },
    {
      title: "Inspect the request.",
      description:
        "Open the inspector, find the event, and examine its payload and headers. Copy the generated curl command.",
    },
    {
      title: "Capture everything.",
      description:
        "See what a sender delivered as you test your integration.",
    },
  ];
  const integrations = [
    {
      title: "Browser, editor, and terminal.",
      description:
        "Use the web inspector, manage bins with the REST API and CLI, or inspect recent requests from the Freebin Helper extension for VS Code.",
    },
    {
      title: "Use your agent.",
      description:
        "Connect an OAuth-capable MCP client to search captures, count matching requests, and inspect payload fields.",
    },
    {
      title: "Share with control.",
      description:
        "Bins are private by default, assign collaborators, and revoke when needed.",
    },
  ];
  const actions = $derived([
    { label: primaryLabel, href: primaryHref, tone: 'primary' as const },
    { label: 'Explore the demo', href: demoHref },
  ]);
</script>

<svelte:head>
  <title>Freebin — Webhook debugging | freebin.org</title>
  <meta
    name="description"
    content="Freebin by Corridora captures HTTP requests so you can inspect webhooks, replay traffic, and debug integrations from your browser, editor, terminal, or MCP client."
  />
</svelte:head>
<svelte:element this={landmark ? 'main' : 'div'} data-view="Home" class="freebin-product">
  <MarketingHero titleLines={['See exactly', 'what arrived.']} highlight="what arrived."
    descriptionLines={['Capture HTTP requests, inspect webhook payloads, and replay traffic while you build. Freebin gives your integration visibility from the start.']}
    {actions} breadcrumb={[{ label: 'Corridora', href: 'https://corridora.ai/' }, { label: 'Freebin' }]}
    foundationLabel="Built for integration work"
    foundationItems={['Private bins', 'Live request inspection', 'REST API, CLI, and MCP']}>
    {#snippet visual()}
      <figure class="product-screenshot">
        <img src={requestResults} width={1320} height={910} fetchpriority="high"
          alt="Freebin request results showing captured webhooks and an expanded order request with headers and JSON payload." />
        <figcaption>Captured requests, headers, and payloads in one view.</figcaption>
      </figure>
    {/snippet}
  </MarketingHero>

  <FeatureSection id="capabilities" eyebrow="Webhook debugging" title="Work with the full request.">
    <FeatureGrid columns={3}>
      {#each capabilities as item (item.title)}<FeatureCard {...item} />{/each}
    </FeatureGrid>
  </FeatureSection>

  <FeatureSection id="workflow" tone="sunken" eyebrow="Capture and see" title="A shorter path.">
    <MarketingStepList steps={workflow} layout="columns" label="Freebin debugging workflow" />
  </FeatureSection>

  <FeatureSection id="integrations" eyebrow="Fits your workflow" title="Inspect it all. Automate as needed.">
    <FeatureGrid columns={3}>
      {#each integrations as item (item.title)}<FeatureCard {...item} />{/each}
    </FeatureGrid>
  </FeatureSection>

  <FeatureSection id="by-corridora" tone="sunken" layout="columns" eyebrow="Built by Corridora"
    title="A focused tool for the requests between systems."
    description="Corridora builds tools for understanding how software behaves. Freebin brings that focus to incoming HTTP traffic and webhook integrations.">
    <FeatureCard title="Open source. Ready for your own environment."
      description="Use the hosted Freebin service, run it locally, or deploy your own instance. The source is available under the MIT license."
      link={{ label: 'Explore Freebin on GitHub', href: 'https://github.com/corridora/freebin' }} />
  </FeatureSection>

  <FeatureSection id="getting-started" spacing="sm" title="Start with a capture."
    description="Explore the public demo, then use the documentation to connect your own sender or set up a local instance.">
    <MarketingActions label="Freebin resources" actions={[
      { label: 'Explore the demo', href: demoHref },
      { label: 'Read the docs', href: docsHref },
    ]} />
  </FeatureSection>

  <CtaBand eyebrow="Freebin by Corridora" title="Give your next webhook a place to land."
    description="Inspect the request, check the content, and get your integration working."
    actions={[{ label: primaryLabel, href: primaryHref, tone: 'primary' }]} />
</svelte:element>

<style>
  .product-screenshot { min-width: 0; margin: 0; }
  .product-screenshot img {
    display: block;
    width: 100%;
    height: auto;
    border: var(--control-border-width) solid var(--line-strong);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-lg);
  }
  .product-screenshot figcaption {
    margin-top: var(--space-4);
    color: var(--muted);
    font-size: var(--font-size-ui);
    line-height: var(--line-height-small);
    text-align: center;
  }
</style>
