/**
 * Places a popover beside its trigger in browsers without CSS anchor
 * positioning (Firefox, older Safari); where `position-area` works the CSS
 * does it and this is a no-op. Writes through the CSSOM (`el.style`), which
 * a CSP without 'unsafe-inline' still allows. Returns a function that stops
 * following the trigger (call it when the popover closes).
 */
import { type PlacementOptions, popoverPlacement } from "#lib/utils/popoverPlacement.js";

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
