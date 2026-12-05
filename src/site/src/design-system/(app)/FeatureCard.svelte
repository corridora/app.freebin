<script lang="ts">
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
  let { title, description }: Feature = $props();
</script>

<article class="product-card">
  <h3>{title}</h3>
  <p>{description}</p>
</article>
