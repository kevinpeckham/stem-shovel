<script lang="ts">
	import type { Snippet } from "svelte";
	import { placePopover, watchPopoverSides } from "#lib/utils/anchorFallback.js";
	import type { PopoverSides } from "#lib/utils/popoverSides.js";

	/**
	 * A ⋯ button opening a small menu of actions, links or custom snippets in
	 * a native popover, placed beside the button by CSS anchor positioning
	 * (`position-area`) with a JS fallback (src/lib/utils/anchorFallback.ts).
	 * Which side it opens on is chosen here as it opens (`popoverSides`: the
	 * side asked for, or the other where it does not fit), not by the
	 * browser's `position-try-fallbacks`, which cost the menu its background.
	 * Light dismiss, Escape and focus leaving the menu close it; `bind:openState`
	 * lets a parent open or close it too. With `at`, the trigger is a hidden
	 * anchor at those viewport coordinates instead of a button: the menu opens
	 * at the pointer (PointerMenu.svelte wraps this for the waveforms' menus).
	 */

	type Position = "bottom left" | "bottom right" | "top left" | "top right";

	interface ContextMenuItem {
		/** Show the item at all (default yes). */
		condition?: boolean | (() => boolean);
		disabled?: boolean | null;
		/** The text of a plain item, rendered as HTML (never user text); a snippet item brings its own markup. */
		label?: string | (() => string);
		action?: () => void | Promise<void> | null;
		href?: string | null;
		iconClass?: string | null;
		/** A custom icon (inline SVG, say) in place of `iconClass`. */
		icon?: Snippet;
		kind?: "link" | "button" | "notice" | "snippet" | "divider" | "heading" | null;
		notice?: string | null;
		popovertarget?: string | null;
		title?: string | null;
		target?: string | null;
		/** Fully custom item; can contain any markup, including interactive elements. **/
		snippet?: Snippet;
		id?: string;
	}

	interface Props {
		ariaLabel?: string | null;
		/** Viewport coordinates of a pointer: the trigger becomes a hidden 1 px anchor there and the menu opens below and to its right, flipping at the edges. */
		at?: { x: number; y: number } | null;
		/** The trigger's own look; replaces the default chrome (`button button-sm` makes it one of a toolbar's buttons). */
		buttonBaseClasses?: string | null;
		/** Added to the trigger's classes. */
		buttonClasses?: string | null;
		clearButtonBaseClasses?: boolean;
		dataActive?: boolean;
		disabled?: boolean;
		/** The trigger's icon; the ⋯ by default. */
		iconClass?: string;
		/** Text after the trigger's icon (a labeled button rather than a ⋯). */
		label?: string | null;
		labelClasses?: string | null;
		items?: ContextMenuItem[] | null;
		openState?: "open" | "closed";
		popoverClasses?: string | null;
		position?: Position | null;
		title?: string | null;
	}

	let {
		ariaLabel = "More actions",
		at = null,
		buttonBaseClasses = "bg-dark cursor-pointer disabled-text-current/10 px-3 py-2 grid place-items-center border border-current/10 leading-none rounded-md disabled-opacity-60",
		buttonClasses = "",
		clearButtonBaseClasses = false,
		dataActive = false,
		disabled = false,
		iconClass = "i-ph-dots-three-vertical-bold",
		label = null,
		labelClasses = "",
		items = [],
		popoverClasses = "",
		position = "bottom left",
		openState = $bindable("closed"),
		title = null,
	}: Props = $props();

	// get component id
	const uid = $props.id();
	// const buttonId = $derived(`context-menu-${uid}-button`);
	const popoverId = $derived(`context-menu-${uid}-popover`);
	// const anchorName = $derived(`--context-menu-${uid}-anchor`);

	// state
	let buttonEl: HTMLElement | null = $state(null);
	let popoverEl: HTMLElement | null = $state(null);

	/** What the popover actually is (from its toggle events), so the effect below never loops. */
	let actuallyOpen = $state(false);
	let stopFallback: (() => void) | null = null;

	// Parent -> popover: bind:openState opens or closes it; a matching state does nothing. Opening goes
	// through the trigger's click so the button is the popover's invoker: that is what gives
	// `position-area` its anchor (showPopover() alone would put the menu at the viewport's corner).
	// why $effect: drives the popover API from bind:openState; showing goes through the invoker's click so the anchor holds (a DOM boundary)
	$effect(() => {
		if (!popoverEl) return;
		if (openState === "open" && !actuallyOpen) {
			if (buttonEl) buttonEl.click();
			else popoverEl.showPopover();
		}
		if (openState === "closed" && actuallyOpen) popoverEl.hidePopover();
	});
	// why $effect: removes the placement's listeners on unmount
	$effect(() => () => {
		stopFallback?.();
		stopSides?.();
	});

	/** The side asked for: `position`'s, or below and to the right of the pointer. */
	let wanted = $derived.by((): { block: "bottom" | "top"; inline: "left" | "right" } => {
		const where = at ? "bottom right" : (position ?? "bottom left");
		return {
			block: where.startsWith("top") ? "top" : "bottom",
			// "bottom left" (span-left) lines the menu up with the button's right edge.
			inline: where.endsWith("left") ? "left" : "right",
		};
	});
	/** The side chosen while the menu is open (null closed: the next opening starts from the side asked for). */
	let sides = $state<PopoverSides | null>(null);
	/** Open but not yet measured: hidden for that moment, so the menu is never seen on the side it then leaves. */
	let placing = $state(false);
	let stopSides: (() => void) | null = null;

	function onBeforeToggle(e: ToggleEvent) {
		if (e.newState === "open") placing = true;
	}
	function onToggle(e: ToggleEvent) {
		actuallyOpen = e.newState === "open";
		openState = actuallyOpen ? "open" : "closed";
		stopFallback?.();
		stopFallback = null;
		stopSides?.();
		stopSides = null;
		sides = null;
		if (actuallyOpen && buttonEl && popoverEl) {
			// At the pointer the menu may also turn to the left at the viewport's edge.
			stopSides = watchPopoverSides(
				popoverEl,
				buttonEl,
				{ ...wanted, narrow: at ? "flip" : undefined },
				(chosen) => (sides = chosen),
			);
			const shown: PopoverSides = sides ?? wanted;
			stopFallback = placePopover(popoverEl, buttonEl, {
				side: shown.block,
				align: shown.inline === "left" ? "end" : "start",
			});
		}
		placing = false;
	}

	// Close when focus moves out of the popover (e.g. Tab past the last item),
	// so an open panel isn't left behind when the user is no longer in it
	function onFocusOut(e: FocusEvent) {
		const next = e.relatedTarget as Node | null;
		if (next && !popoverEl?.contains(next)) popoverEl?.hidePopover();
	}

	// The sides -> static classes (no per-instance values, so CSP-safe). The popover is position: fixed,
	// so its anchor areas are the visible space beside the button (absolute would measure from the top
	// of the document). No `position-try-fallbacks`: the side is chosen in script (onToggle).
	const AREA_CLASSES: Record<string, string> = {
		"bottom left": "[position-area:bottom_span-left] [margin:0.25rem_0_0]",
		"bottom right": "[position-area:bottom_span-right] [margin:0.25rem_0_0]",
		"top left": "[position-area:top_span-left] [margin:0_0_0.25rem]",
		"top right": "[position-area:top_span-right] [margin:0_0_0.25rem]",
	};
	/**
	 * The popover's placement classes. At the pointer the minimum width matters: a popover with an
	 * automatic width shrinks to the room left beside the anchor instead of overflowing it, and the
	 * side is chosen from the width it has.
	 */
	let placementClasses = $derived.by(() => {
		const shown = sides ?? wanted;
		const area = AREA_CLASSES[`${shown.block} ${shown.inline}`] ?? AREA_CLASSES["bottom left"];
		return `${at ? "min-w-56" : ""} ${area} ${placing ? "invisible" : ""}`;
	});

	async function run(item: ContextMenuItem) {
		popoverEl?.hidePopover();
		await item.action?.();
	}
</script>

<div class={at ? "contents" : "grid"}>
	<!-- button; with `at`, a hidden anchor at the pointer (position: fixed, so the top layer's popover anchors to the viewport point) -->
	<button
		bind:this={buttonEl}
		data-active={dataActive}
		data-open={openState}
		type="button"
		aria-label={ariaLabel}
		aria-hidden={at ? "true" : undefined}
		tabindex={at ? -1 : undefined}
		{disabled}
		popovertarget={popoverId}
		{title}
		class={
			at
				? "fixed w-px h-px p-0 border-0 opacity-0 pointer-events-none"
				: `${clearButtonBaseClasses ? "" : buttonBaseClasses}  ${buttonClasses}`
		}
		style:left={at ? `${at.x}px` : undefined}
		style:top={at ? `${at.y}px` : undefined}
	>
		<span class={iconClass} aria-hidden="true"></span>
		{#if label}<span class={labelClasses}>{label}</span>{/if}
	</button>

	<!-- popover: at most 400 px tall and never more than the room on its side of the button (100% is the anchor
	     area's height; 0.5rem is the gap and a little kept at the window's edge), so a long menu in a short
	     window scrolls where it ran off the window's foot. A caller that wants a taller menu passes
	     `!max-h-[calc(100%-0.5rem)]`, never a share of the window (`vh`), which the room does not hold. -->
	<div
		id={popoverId}
		bind:this={popoverEl}
		popover="auto"
		class="{placementClasses} h-auto overflow-x-hidden overflow-y-auto fixed bg-oxford rounded-md mt-1 text-current px-0 pt-3 pb-4 border border-current/0 text-0.9em max-h-[min(400px,calc(100%-0.5rem))] {popoverClasses}"
		onbeforetoggle={onBeforeToggle}
		ontoggle={onToggle}
		onfocusout={onFocusOut}
	>
		<ul class="m-0 p-0 list-none grid grid-cols-1">
			{#each items ?? [] as item, i (item.id ?? i)}
				{#if
					item.condition == null ||
					(typeof item.condition === "function" ? item.condition() : item.condition)
				}
					<li class="bg-transparent group">
						{#if item.snippet && (item.kind === "snippet" || !item.kind)}
							{@render item.snippet()}
						{:else if item.href && (item.kind === "link" || !item.kind)}
							<a
								id={item.id ?? null}
								href={item.href}
								title={item.title}
								target={item.target}
								onclick={() => popoverEl?.hidePopover()}
								class="block w-full text-left opacity-90 px-3 py-1.5 hover-bg-blue-100/10 hover-opacity-100 focus-visible:bg-white/10"
							>
								{#if item.notice}
									<div>{item.notice}</div>
								{/if}
								<div class="flex items-center gap-2">
									{#if item.icon}
										<div class="w-1em grid place-items-center">{@render item.icon()}</div>
									{:else if item.iconClass}
										<div class="w-1em {item.iconClass}"></div>
									{/if}
									<span>{@html typeof item.label === "function" ? item.label() : item.label}</span>
								</div>
							</a>
						{:else if (item.action && !item.kind) || item.kind === "button"}
							<button
								id={item.id ?? null}
								disabled={item.disabled ?? false}
								type="button"
								title={item.title}
								onclick={() => run(item)}
								popovertarget={item.popovertarget ?? null}
								class="block w-full text-left opacity-90 px-3 py-1.5 hover-bg-blue-100/10 hover-opacity-100 disabled-opacity-60 disabled-hover-bg-transparent focus-visible-bg-white/10"
							>
								<div class="flex items-center gap-2">
									{#if item.icon}
										<div class="w-1em grid place-items-center">{@render item.icon()}</div>
									{:else if item.iconClass}
										<div class="w-1em {item.iconClass}"></div>
									{/if}
									<span>{@html typeof item.label === "function" ? item.label() : item.label}</span>
								</div>
							</button>
						{:else if item.notice && (item.kind === "notice" || !item.kind)}
							<div class="border-b border-current/20 px-3 pb-2 opacity-80">
								{item.notice}
							</div>
						{:else if item.kind === "heading" && item.label}
							<div
								class="group-not-first-border-t border-current/10 uppercase text-0.8em text-accent px-3 pt-2"
							>
								{typeof item.label === "function" ? item.label() : item.label}
							</div>
						{:else if item.kind === "divider"}
							<div class="border-b border-current/10 px-3 pb-2 opacity-80"></div>
						{/if}
					</li>
				{/if}
			{/each}
		</ul>
	</div>
</div>
