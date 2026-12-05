<script lang="ts">
  import { appPath } from "@/mount-path.js";
  import "./styles/ProductBrand.css";
</script>

<span class="product-brand" role="img" aria-label="Freebin by Corridora">
  <span class="product-brand-main" aria-hidden="true">
    <span class="product-brand-mark">
      <img src={appPath("/freebin.svg")} width={24} height={24} alt="" />
    </span>
    <span>Freebin</span>
  </span>
  <span class="product-brand-byline" aria-hidden="true">
    <span>by</span>
    <svg
      class="product-brand-corridora"
      viewBox="0 0 356 64"
      width={72}
      height={13}
      aria-hidden="true"
    >
      <g fill="none" stroke-width="8" stroke-linejoin="round">
        <path
          d="M44 8H14A10 10 0 0 0 4 18V46A10 10 0 0 0 14 56H44"
          class="product-brand-accent"
        ></path>
        <g stroke="currentColor">
          <rect x="55" y="28" width="28" height="28" rx="8"></rect>
          <path d="M98 60V36A8 8 0 0 1 106 28H122"></path>
          <path d="M133 60V36A8 8 0 0 1 141 28H157"></path>
          <path d="M168 28V60"></path>
          <path
            d="M215 4V60M215 28H191A8 8 0 0 0 183 36V48A8 8 0 0 0 191 56H215"
          ></path>
          <rect x="230" y="28" width="28" height="28" rx="8"></rect>
          <path d="M273 60V36A8 8 0 0 1 281 28H297"></path>
          <path
            d="M308 28H328A8 8 0 0 1 336 36V60M336 42H315A7 7 0 0 0 315 56H336"
          ></path>
        </g>
        <g fill="currentColor" stroke="none">
          <rect x="164" y="10" width="8" height="8" rx="1"></rect>
          <rect x="347" y="52" width="8" height="8" rx="1"></rect>
        </g>
      </g>
    </svg>
  </span>
</span>
