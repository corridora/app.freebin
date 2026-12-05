<script lang="ts">
  import { appPath } from "@/mount-path.js";
  import { fetchJSON } from "@/src/lib/browser";
  import "./styles/Home.css";
  import FeatureCard from "./FeatureCard.svelte";
  import ProductSection from "./ProductSection.svelte";
  import type { Snippet } from "svelte";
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
