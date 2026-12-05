<script lang="ts">
  import { page } from "$app/state";
  import { appPath } from "@/mount-path.js";
  import { fetchJSON } from "@/src/lib/browser";
  import "./styles/Home.css";
  import FeatureCard from "./FeatureCard.svelte";
  import ProductSection from "./ProductSection.svelte";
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
        "See what a sender delivered and available as you test your integration.",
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
  type Feature = { title: string; description: string };

  let layout = $derived(page.data.layout);
  let signedIn = $derived(Boolean(layout?.headerUser));
  let actionLabel = $derived(signedIn ? "View bins" : "Sign up");
  let actionHref = $derived(signedIn ? "/account" : "/account?intent=signup");
</script>

<svelte:head>
  <title>Freebin — Webhook debugging | freebin.org</title>
  <meta
    name="description"
    content="Freebin by Corridora captures HTTP requests so you can inspect webhooks, replay traffic, and debug integrations from your browser, editor, terminal, or MCP client."
  />
</svelte:head>
<main data-view="Home" class="freebin-product">
  <section class="product-hero" aria-labelledby="freebin-title">
    <div class="product-inner">
      <div class="product-hero-grid">
        <div class="product-hero-copy">
          <nav class="product-breadcrumb" aria-label="Breadcrumb">
            <a href="https://corridora.ai/">Corridora</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Freebin</span>
          </nav>
          <h1 id="freebin-title">
            <span>See exactly</span>
            <span>
              <span class="product-highlight">
                <svg
                  viewBox="0 0 200 40"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 9 C30 6 62 8.5 96 6.8 S160 7.6 196 5.6 C199 12 199.5 26 197 34.5 C166 36.2 132 34.4 100 35.6 S38 34.6 4 36 C1 27 1.2 15 3 9 Z"
                  ></path>
                </svg>
                what arrived.
              </span>
            </span>
          </h1>
          <p class="product-lede">
            Capture HTTP requests, inspect webhook payloads, and replay traffic
            while you build. Freebin gives your integration visibility from from
            the start.
          </p>
          <div class="product-actions" role="group" aria-label="Get started">
            <a class="product-primary" href={appPath(actionHref)}>
              {actionLabel}
            </a>
            <a href={appPath("/demo")}>Explore the demo</a>
          </div>
        </div>
        <figure class="product-screenshot">
          <img
            src={appPath("/images/request-results.png")}
            alt="Freebin request results showing captured webhooks and an expanded order request with headers and JSON payload."
            width={1320}
            height={910}
            fetchpriority="high"
          />
          <figcaption>
            Captured requests, headers, and payloads in one view.
          </figcaption>
        </figure>
      </div>
      <div class="product-foundation">
        <p>Built for integration work</p>
        <span>Private bins</span>
        <span>Live request inspection</span>
        <span>REST API, CLI, and MCP</span>
      </div>
    </div>
  </section>
  <ProductSection
    id="capabilities"
    eyebrow="Webhook debugging"
    title="Work with the full request."
  >
    <div class="product-grid">
      {#each capabilities as item}
        <FeatureCard {...item}></FeatureCard>
      {/each}
    </div>
  </ProductSection>
  <ProductSection
    id="workflow"
    sunken
    eyebrow="Capture and see"
    title="A shorter path."
  >
    <ol class="product-steps" aria-label="Freebin debugging workflow">
      {#each workflow as item, index}
        <li>
          <span class="product-step-number" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <h3>{item.title}</h3>
          <p>{item.description}</p>
        </li>
      {/each}
    </ol>
  </ProductSection>
  <ProductSection
    id="integrations"
    eyebrow="Fits your workflow"
    title="Inspect it all. Automate as needed."
  >
    <div class="product-grid">
      {#each integrations as item}
        <FeatureCard {...item}></FeatureCard>
      {/each}
    </div>
  </ProductSection>
  <ProductSection
    id="by-corridora"
    sunken
    columns
    eyebrow="Built by Corridora"
    title="A focused tool for the requests between systems."
    description="Corridora builds tools for understanding how software behaves. Freebin brings that focus to incoming HTTP traffic and webhook integrations."
  >
    <article class="product-card">
      <h3>Open source. Ready for your own environment.</h3>
      <p>
        Use the hosted Freebin service, run it locally, or deploy your own
        instance. The source is available under the MIT license.
      </p>
      <a class="product-text-link" href="https://github.com/corridora/freebin">
        Explore Freebin on GitHub <span aria-hidden="true">→</span>
      </a>
    </article>
  </ProductSection>
  <ProductSection
    id="getting-started"
    title="Start with a capture."
    description="Explore the public demo, then use the documentation to connect your own sender or set up a local instance."
  >
    <div class="product-actions" role="group" aria-label="Freebin resources">
      <a href={appPath("/demo")}>Explore the demo</a>
      <a href={appPath("/docs")}>Read the docs</a>
    </div>
  </ProductSection>
  <section class="product-cta" aria-labelledby="freebin-cta-title">
    <div class="product-inner">
      <p>Freebin by Corridora</p>
      <h2 id="freebin-cta-title">Give your next webhook a place to land.</h2>
      <p>
        Inspect the request, check the content, and get your integration
        working.
      </p>
      <div
        class="product-actions"
        role="group"
        aria-label="Give your next webhook a place to land."
      >
        <a class="product-primary" href={appPath(actionHref)}>
          {actionLabel}
        </a>
      </div>
    </div>
  </section>
</main>
