<script module lang="ts">
	/** The stacking order the panels share: a click or focus inside a panel brings it above the others (Kevin). */
	let topZ = 40;
</script>

<script lang="ts">
	import type { Snippet } from "svelte";
	import type { Attachment } from "svelte/attachments";

	/**
	 * A floating, draggable, resizable panel for a desktop page (the Idea
	 * Recorder's drum machine, docs/demo-recording.md "The drum machine
	 * panel"): fixed to the viewport, dragged by its header (pointer capture,
	 * so a fast drag never loses it), resized by the browser's own corner
	 * handle (`resize`), its place and size remembered per browser under
	 * `storageKey`. Opening clamps it into the viewport, so a panel left off
	 * a wider screen is reachable on a narrower one. The body is a
	 * `@container`, so what it holds lays itself out by the panel's width.
	 * Below the lg breakpoint the same panel docks: a block in the page's
	 * flow where it is rendered, full width, the header kept (the piano under
	 * the recorder on a phone), the place and size classes and the drag only
	 * taking effect from lg, through variants, so one instance serves both.
	 */
	interface Props {
		open: boolean;
		title: string;
		storageKey: string;
		/** The starting size; the minimum the handle allows is 480 × `minHeight` (320 unless a short panel says less, like the sessions player's). */
		width?: number;
		height?: number;
		minHeight?: number;
		/** Extra controls in the header, before the close button. */
		controls?: Snippet;
		children: Snippet;
		onminimise: () => void;
		/** Float from lg (the default), or stay docked in the flow at every width (the notes, until popped out). */
		floating?: boolean;
		/** Show the close button (off for a panel that is always there, like the notes). */
		closable?: boolean;
		/** Extra classes on the panel's root (`h-full` for a docked panel that fills its column). */
		extraClass?: string;
		/** Keep the panel mounted while closed, hidden rather than gone (the stem player: its decoded audio and playback survive a minimize). */
		keep?: boolean;
		/**
		 * Docked, the panel is as tall as what it holds and the page scrolls it, so nothing inside it scrolls: its body is
		 * then no scroll container, and something sticky inside sticks to the window (the song page's transport). Without
		 * this the body's `overflow: auto` is the nearest scroller, one that never moves, and sticky does nothing. Not for
		 * a docked panel given a height (`h-full`), whose body has to scroll; floating, the body scrolls as ever.
		 */
		scrollsWithPage?: boolean;
		/**
		 * Where the panel opens while no place is remembered for it: the top right (the default), or the top left for
		 * one that opens beside another (a tuner beside the amp it listens to, which it would otherwise cover).
		 */
		startAt?: "right" | "left";
	}
	let {
		open,
		title,
		storageKey,
		width = 760,
		height = 600,
		minHeight = 320,
		controls,
		children,
		onminimise,
		floating = true,
		closable = true,
		extraClass = "",
		keep = false,
		scrollsWithPage = false,
		startAt = "right",
	}: Props = $props();
	/** Docked in the page's flow with no scrolling of its own: `clip` keeps the root's rounded corners without making a scroll container, as `hidden` would, and the body does not scroll. */
	let overflow = $derived(
		scrollsWithPage && !floating
			? { root: "overflow-clip", body: "" }
			: { root: "overflow-hidden", body: "overflow-auto" },
	);

	let x = $state(24);
	let y = $state(96);
	let z = $state(40);
	function raise() {
		if (z < topZ) z = ++topZ;
		else if (z === 40) z = ++topZ;
	}
	// The props seed the size; from here the panel's own handle and the remembered place set it.
	// svelte-ignore state_referenced_locally
	let w = $state(width);
	// svelte-ignore state_referenced_locally
	let h = $state(height);
	let placed = false;

	function remember() {
		try {
			localStorage.setItem(storageKey, JSON.stringify({ x, y, w, h }));
		} catch {
			// Private mode or a full store: the place lasts for this page only.
		}
	}
	/** The remembered place, clamped so the header is always on screen. */
	function place() {
		let saved: { x: number; y: number; w: number; h: number } | null = null;
		try {
			saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
		} catch {
			// A corrupt entry, or no storage: placed as if nothing were remembered.
		}
		if (saved && [saved.x, saved.y, saved.w, saved.h].every(Number.isFinite)) {
			w = Math.max(480, Math.min(window.innerWidth - 16, saved.w));
			h = Math.max(minHeight, Math.min(window.innerHeight - 16, saved.h));
			x = saved.x;
			y = saved.y;
		} else {
			w = Math.min(width, window.innerWidth - 48);
			h = Math.min(height, window.innerHeight - 120);
			x = startAt === "left" ? 24 : Math.max(8, window.innerWidth - w - 24);
			y = 96;
		}
		x = Math.max(8, Math.min(window.innerWidth - 120, x));
		y = Math.max(8, Math.min(window.innerHeight - 48, y));
	}
	// why $effect: the place is read from storage and clamped to the viewport the moment the panel opens, which the `open` prop drives from the page
	$effect(() => {
		if (open && !placed) {
			placed = true;
			place();
			raise();
		}
		if (!open) placed = false;
	});

	// Dragging by the header.
	let drag: { dx: number; dy: number } | null = null;
	function onpointerdown(e: PointerEvent) {
		if ((e.target as HTMLElement).closest("button, input, select, a, label")) return;
		// Docked (below lg) there is nothing to drag.
		const panel = (e.currentTarget as HTMLElement).parentElement;
		if (panel && getComputedStyle(panel).position !== "fixed") return;
		drag = { dx: e.clientX - x, dy: e.clientY - y };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		e.preventDefault();
	}
	function onpointermove(e: PointerEvent) {
		if (!drag) return;
		x = Math.max(8, Math.min(window.innerWidth - 120, e.clientX - drag.dx));
		y = Math.max(8, Math.min(window.innerHeight - 48, e.clientY - drag.dy));
	}
	function onpointerup() {
		if (!drag) return;
		drag = null;
		remember();
	}
	// The size follows the corner handle (the browser's own resize); remembered as it settles.
	let sizeTimer: ReturnType<typeof setTimeout> | null = null;
	const sized: Attachment<HTMLElement> = (node) => {
		const ro = new ResizeObserver(() => {
			// The outer size (the border counts, as the style does); a reading under the minimum is the panel on its way out; docked, the size is the page's.
			if (!node.isConnected || getComputedStyle(node).position !== "fixed") return;
			if (node.offsetWidth < 480 || node.offsetHeight < minHeight) return;
			w = node.offsetWidth;
			h = node.offsetHeight;
			if (sizeTimer) clearTimeout(sizeTimer);
			sizeTimer = setTimeout(remember, 300);
		});
		ro.observe(node);
		return () => {
			ro.disconnect();
			if (sizeTimer) clearTimeout(sizeTimer);
			sizeTimer = null;
		};
	};
	// The browser's resize handle writes the size into the element's own style, which would hold when the
	// panel docks back into the page (Kevin: a docked panel goes back to its original size): docking clears it.
	const undocked: Attachment<HTMLElement> = (node) => {
		if (!floating) {
			node.style.width = "";
			node.style.height = "";
		}
	};
</script>

{#if open || keep}
	<div
		class="relative w-full grid grid-rows-[auto_1fr] rounded-lg border border-current/15 bg-oxford shadow-lg shadow-black/40 {overflow.root} {extraClass} {open
			? ''
			: '!hidden'} {floating
			? 'lg-fixed lg-z-[var(--fp-z)] lg-shadow-2xl lg-shadow-black/60 lg-resize lg-min-w-480px lg-min-h-[var(--fp-min-h)] lg-max-w-[calc(100vw-16px)] lg-max-h-[calc(100vh-16px)] lg-left-[var(--fp-x)] lg-top-[var(--fp-y)] lg-w-[var(--fp-w)] lg-h-[var(--fp-h)]'
			: ''}"
		style:--fp-x="{x}px"
		style:--fp-y="{y}px"
		style:--fp-w="{w}px"
		style:--fp-h="{h}px"
		style:--fp-min-h="{minHeight}px"
		style:--fp-z={z}
		{@attach sized}
		{@attach undocked}
		onpointerdowncapture={raise}
		onfocusincapture={raise}
		aria-label={title}
		role="dialog"
	>
		<!-- The drag handle is a pointer affordance; the toolbar button and Minimize cover the keyboard. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<header
			class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 border-b border-current/10 bg-oxford-800 select-none {floating
				? 'lg-cursor-move lg-touch-none'
				: ''}"
			{onpointerdown}
			{onpointermove}
			{onpointerup}
			onpointercancel={onpointerup}
		>
			<!-- The grip shows only where the panel can be dragged: floating, from lg (docked it misled). -->
			<span
				class="i-ph-dots-six-vertical opacity-50 hidden {floating ? 'lg-inline-block' : ''}"
				aria-hidden="true"
			></span>
			<span class="font-600 text-14px grow">{title}</span>
			{@render controls?.()}
			{#if closable}
				<button
					class="button button-xs"
					type="button"
					title="Close"
					aria-label="Close {title}"
					onclick={onminimise}
				>
					<span class="i-ph-x" aria-hidden="true"></span>
				</button>
			{/if}
		</header>
		<div class="@container min-h-0 p-3 {overflow.body}">
			{@render children()}
		</div>
	</div>
{/if}
