<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import "./styles/Tooltip.css";

  let {
    content,
    disabled = false,
    children,
  }: {
    content: string;
    disabled?: boolean;
    children: Snippet<[HTMLAttributes<HTMLElement>]>;
  } = $props();
  const id = $props.id();
  let anchor = $state<HTMLElement>();
  let popup = $state<HTMLSpanElement>();
  let open = $state(false);
  let focused = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let visible = $derived(open && !disabled);

  function cancelClose() {
    clearTimeout(timer);
  }
  function close() {
    cancelClose();
    open = false;
  }
  function leave() {
    cancelClose();
    if (!focused) timer = setTimeout(close, 120);
  }

  // The popup must remain visible while its account-menu details are closed.
  function portal(panel: HTMLElement) {
    panel.ownerDocument.body.appendChild(panel);
    return { destroy: () => panel.remove() };
  }

  onMount(() => cancelClose);
  $effect(() => {
    if (disabled) close();
  });
  $effect(() => {
    const target = anchor;
    const panel = popup;
    if (!visible || !target || !panel) return;
    function position() {
      if (!target || !panel) return;
      const bounds = target.getBoundingClientRect();
      const below = Math.max(0, innerHeight - bounds.bottom - 16);
      const above = Math.max(0, bounds.top - 16);
      const top = below < panel.offsetHeight && above > below;
      panel.style.maxHeight = `${top ? above : below}px`;
      panel.style.left = `${Math.max(8, Math.min(bounds.left, innerWidth - panel.offsetWidth - 8))}px`;
      panel.style.top = `${top ? Math.max(8, bounds.top - panel.offsetHeight - 8) : bounds.bottom + 8}px`;
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    function outside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !target?.contains(event.target) &&
        !panel?.contains(event.target)
      )
        close();
    }
    panel.showPopover?.();
    position();
    const observer = new ResizeObserver(position);
    observer.observe(target);
    observer.observe(panel);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.addEventListener("keydown", escape);
    window.addEventListener("pointerdown", outside);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("pointerdown", outside);
      if (panel.matches(":popover-open")) panel.hidePopover?.();
    };
  });
</script>

{@render children({
  "aria-describedby": visible ? id : undefined,
  onpointerenter: (event) => {
    anchor = event.currentTarget;
    cancelClose();
    open = true;
  },
  onpointerleave: leave,
  onfocus: (event) => {
    anchor = event.currentTarget;
    focused = true;
    cancelClose();
    open = true;
  },
  onblur: () => {
    focused = false;
    close();
  },
  onclick: close,
})}
{#if visible}
  <span
    bind:this={popup}
    use:portal
    {id}
    class="cx-tooltip-popup freebin-tooltip-popup"
    role="tooltip"
    popover="manual"
    onpointerenter={cancelClose}
    onpointerleave={leave}
  >
    {content}
  </span>
{/if}
