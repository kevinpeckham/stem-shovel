<script lang="ts">
	import { onDestroy, type Snippet } from "svelte";
	import { placePopover, watchPopoverSides } from "#lib/utils/anchorFallback.js";
	import type { PopoverSides } from "#lib/utils/popoverSides.js";

	/**
	 * A small info button that opens an anchored popover with a short
	 * explanation. Tap or click (not hover, so it works on a phone); the
	 * popover is a native `popover="auto"`, so Escape and a click outside
	 * close it and it sits in the top layer above everything. Anchored to the
	 * button by CSS anchor positioning (the button is its invoker, so its
	 * anchor): under it, lined up with its left edge, following it as the page
	 * scrolls. It opens above where there is no room below, and where it is
	 * wider than the room to the button's right (a phone) it takes the
	 * viewport's width and is centered on the button instead. The side is
	 * chosen here as it opens (`popoverSides`), not by the browser's
	 * `position-try-fallbacks`, which cost a popover its background while a
	 * fallback was in effect. A browser without anchor positioning gets the
	 * same from script (src/lib/utils/anchorFallback.ts).
	 *
	 * Pass `text` for a sentence or two, or `children` for richer content.
	 */
	interface Props {
		text?: string;
		/** The button's accessible name. */
		label?: string;
		/** Popover width class; the viewport caps it. */
		width?: string;
		/** Extra classes on the button. */
		class?: string;
		children?: Snippet;
	}
	let { text, label = "More info", width = "w-72", class: cls = "", children }: Props = $props();

	const id = `info-tip-${Math.random().toString(36).slice(2, 8)}`;
	let buttonEl = $state<HTMLButtonElement | null>(null);
	let tipEl = $state<HTMLDivElement | null>(null);

	const WANTED = { block: "bottom", inline: "right", gap: 6, edge: 8, narrow: "center" } as const;
	// The sides -> static classes (CSP-safe): beside the button from its left edge, or centered on it.
	const AREA_CLASSES: Record<string, string> = {
		"bottom right": "[position-area:bottom_span-right]",
		"top right": "[position-area:top_span-right]",
		"bottom center": "[position-area:bottom]",
		"top center": "[position-area:top]",
	};
	/** The side chosen while the tip is open (null closed). */
	let sides = $state<PopoverSides | null>(null);
	/** Open but not yet measured: hidden for that moment, so the tip is never seen on the side it then leaves. */
	let placing = $state(false);
	let placementClasses = $derived(
		`${AREA_CLASSES[`${(sides ?? WANTED).block} ${(sides ?? WANTED).inline}`] ?? AREA_CLASSES["bottom right"]} ${placing ? "invisible" : ""}`,
	);

	let stopFallback: (() => void) | null = null;
	let stopSides: (() => void) | null = null;
	function onBeforeToggle(e: ToggleEvent) {
		if (e.newState === "open") placing = true;
	}
	function onToggle(e: ToggleEvent) {
		stopFallback?.();
		stopFallback = null;
		stopSides?.();
		stopSides = null;
		sides = null;
		if (e.newState === "open" && buttonEl && tipEl) {
			stopSides = watchPopoverSides(tipEl, buttonEl, WANTED, (chosen) => (sides = chosen));
			stopFallback = placePopover(tipEl, buttonEl, { gap: 6, keepInView: true });
		}
		placing = false;
	}
	onDestroy(() => {
		stopFallback?.();
		stopSides?.();
	});
</script>

<button
	class="inline-flex items-center justify-center rounded-full text-current/70 hover:text-accent focus-visible:(outline-2 outline-accent) align-middle {cls}"
	type="button"
	bind:this={buttonEl}
	popovertarget={id}
	aria-label={label}
	title={label}
>
	<span class="i-ph-info text-18px" aria-hidden="true"></span>
</button>
<div
	{id}
	popover="auto"
	bind:this={tipEl}
	onbeforetoggle={onBeforeToggle}
	ontoggle={onToggle}
	class="{placementClasses} [margin:6px_8px_6px_0] max-w-[calc(100vw-1rem)] rounded-md border border-white/15 bg-oxford px-4 py-3 text-sm font-400 leading-snug text-neutral-100 text-left shadow-2xl shadow-black/60 {width}"
	role="note"
>
	{#if children}
		{@render children()}
	{:else if text}
		<p>{text}</p>
	{/if}
</div>
