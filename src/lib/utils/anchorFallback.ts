/**
 * Places a popover beside its trigger in browsers without CSS anchor
 * positioning (Firefox, older Safari); where `position-area` works the CSS
 * does it and this is a no-op. Writes through the CSSOM (`el.style`), which
 * a CSP without 'unsafe-inline' still allows. Returns a function that stops
 * following the trigger (call it when the popover closes).
 */
import { type PlacementOptions, popoverPlacement } from "#lib/utils/popoverPlacement.js";
import {
	type PopoverSides,
	type PopoverSidesWanted,
	popoverSides,
} from "#lib/utils/popoverSides.js";

export const supportsAnchor = typeof CSS !== "undefined" && CSS.supports("anchor-name: --a");

/** "stretch" also gives the popover the trigger's width (a listbox under its combobox). */
export type PlaceOptions = PlacementOptions;

export function placePopover(
	popover: HTMLElement,
	trigger: HTMLElement,
	options: PlaceOptions = {},
): () => void {
	if (supportsAnchor) return () => {};
	const place = () => {
		const t = trigger.getBoundingClientRect();
		if (options.align === "stretch") popover.style.setProperty("width", `${t.width}px`);
		// The top layer uses position: fixed, so viewport coordinates work directly.
		const { top, left } = popoverPlacement(
			t,
			popover.getBoundingClientRect(),
			{ width: window.innerWidth, height: window.innerHeight },
			options,
		);
		popover.style.setProperty("position", "fixed");
		popover.style.setProperty("inset", "auto");
		popover.style.setProperty("margin", "0");
		popover.style.setProperty("top", `${top}px`);
		popover.style.setProperty("left", `${left}px`);
	};
	place();
	window.addEventListener("scroll", place, true);
	window.addEventListener("resize", place);
	return () => {
		window.removeEventListener("scroll", place, true);
		window.removeEventListener("resize", place);
	};
}

/**
 * Chooses an open popover's side of its trigger (popoverSides) now, and
 * again as the page scrolls or the window resizes while it stays open,
 * telling `choose` each time the choice changes. The component turns the
 * choice into a plain `position-area` class: the browser's own flip
 * (`position-try-fallbacks`) is not used, since a popover lost its
 * background while one was in effect (FINDINGS.md, 2026-12-06). The
 * popover has to be showing, so it can be measured. Returns a function
 * that stops watching (call it when the popover closes).
 *
 * The side is chosen by the popover's whole height, its content's: a
 * popover is held to the room on its side by its own `max-height` (a
 * share of the anchor area, as ContextMenu's), and one held short below
 * its trigger must not count as fitting there when it would fit above.
 */
export function watchPopoverSides(
	popover: HTMLElement,
	trigger: HTMLElement,
	want: PopoverSidesWanted,
	choose: (sides: PopoverSides) => void,
): () => void {
	let last = "";
	const pick = () => {
		const box = popover.getBoundingClientRect();
		// The content's height plus the borders: what the popover would be if nothing held it.
		const whole = Math.max(box.height, popover.scrollHeight + box.height - popover.clientHeight);
		const sides = popoverSides(
			trigger.getBoundingClientRect(),
			{ width: box.width, height: whole },
			{ width: window.innerWidth, height: window.innerHeight },
			want,
		);
		const key = `${sides.block} ${sides.inline}`;
		if (key === last) return;
		last = key;
		choose(sides);
	};
	pick();
	window.addEventListener("scroll", pick, true);
	window.addEventListener("resize", pick);
	return () => {
		window.removeEventListener("scroll", pick, true);
		window.removeEventListener("resize", pick);
	};
}
