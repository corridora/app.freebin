<script lang="ts">
  import { appPath } from "@/mount-path.js";
  import ProductBrand from "./ProductBrand.svelte";
  import "./styles/Footer.css";
  type FooterProps = {
    isHome?: boolean;
    appVersion?: string;
    appVersionUrl?: string;
  };
  let { appVersion, appVersionUrl, isHome = false }: FooterProps = $props();
</script>

<div data-view="Footer">
  <footer class="marketing-footer">
    <div class="marketing-footer-inner">
      <div class="marketing-footer-grid">
        <div class="marketing-footer-brand">
          {#if isHome}
            <span class="footer-brand">
              <ProductBrand></ProductBrand>
            </span>
          {:else}
            <a
              href={appPath("/")}
              aria-label="Freebin home"
              class="footer-brand"
            >
              <ProductBrand></ProductBrand>
            </a>
          {/if}
          <p>Built for developers.</p>
        </div>
        <nav aria-label="Freebin">
          <h2>Freebin</h2>
          <a href={appPath("/docs")}>API docs</a>
          <a href={appPath("/terms")}>Terms</a>
          <a
            href="https://github.com/corridora/freebin"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
        <nav aria-label="Company">
          <h2>Company</h2>
          <a href="https://www.corridora.ai">Corridora</a>
          <a href="https://www.corridora.ai/blog">Blog</a>
        </nav>
      </div>
      <div class="marketing-footer-bottom">
        <span>© {new Date().getFullYear()} freebin.org</span>
        <span>
          HTTP request inspection by{" "}
          <a href="https://www.corridora.ai">Corridora</a>.
        </span>
        <span>
          Version:{" "}
          {#if appVersion && appVersionUrl}
            <a href={appVersionUrl} target="_blank" rel="noreferrer">
              {appVersion}
            </a>
          {:else}
            {"---"}
          {/if}
        </span>
      </div>
    </div>
  </footer>
</div>
