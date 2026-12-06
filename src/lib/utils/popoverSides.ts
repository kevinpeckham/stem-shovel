export interface PopoverSides {
	block: "bottom" | "top";
	/** "right" runs from the trigger's left edge rightwards (`span-right`), "left" from its right edge leftwards; "center" is centered on it. */
	inline: "right" | "left" | "center";
}

export interface PopoverSidesWanted {
	block: "bottom" | "top";
	inline: "right" | "left";
	/** The space kept between the trigger and the popover (the popover's margin), 4 px unless said. */
	gap?: number;
	/** The space kept at the viewport's edge on the inline axis. */
	edge?: number;
	/** What a popover too wide for its inline side does: nothing (a menu keeps its side), `flip` to the other side (a menu at the pointer), or `center` on the trigger (an info tip on a phone). */
	narrow?: "flip" | "center";
}

/**
 * Which side of its trigger a popover opens on, in viewport coordinates: the
 * side asked for where it fits, the other where only that one does, and the
 * roomier of the two where neither does. Chosen here, and applied as a
 * plain `position-area`, because the browser's own choice
 * (`position-try-fallbacks`) cost the popover its background while a
 * fallback was in effect (FINDINGS.md, 2026-12-06). Pure, so a test needs
 * no DOM.
 */
export function popoverSides(
	trigger: { left: number; top: number; right: number; bottom: number },
	popover: { width: number; height: number },
	viewport: { width: number; height: number },
	want: PopoverSidesWanted,
): PopoverSides {
	const gap = want.gap ?? 4;
	const edge = want.edge ?? 0;
	const room = { bottom: viewport.height - trigger.bottom - gap, top: trigger.top - gap };
	const other = want.block === "bottom" ? "top" : "bottom";
	let block = want.block;
	if (popover.height > room[want.block] && room[other] > room[want.block]) block = other;

	const fits = {
		right: trigger.left + popover.width + edge <= viewport.width,
		left: trigger.right - popover.width - edge >= 0,
	};
	let inline: PopoverSides["inline"] = want.inline;
	if (!fits[want.inline]) {
		if (want.narrow === "center") inline = "center";
		else if (want.narrow === "flip" && fits[want.inline === "right" ? "left" : "right"])
			inline = want.inline === "right" ? "left" : "right";
	}
	return { block, inline };
}
