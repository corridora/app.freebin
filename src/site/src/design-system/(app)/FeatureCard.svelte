<script lang="ts">
  type Feature = { title: string; description: string };
  let { title, description }: Feature = $props();
</script>

<article class="product-card">
  <h3>{title}</h3>
  <p>{description}</p>
</article>
