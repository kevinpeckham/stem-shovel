export interface PlacementOptions {
	side?: "bottom" | "top";
	/** Which edge of the trigger the popover lines up with ("stretch" lines up as "start"). */
	align?: "start" | "end" | "stretch";
	gap?: number;
	/**
	 * Keep the popover inside the viewport: pulled back from the right edge,
	 * and opened above a trigger with no room below (an info tip, whose text
	 * can be long; a menu keeps its side).
	 */
	keepInView?: boolean;
}

/** The margin `keepInView` leaves between the popover and the viewport's edges. */
const EDGE = 8;

/**
 * Where a popover goes beside its trigger, in viewport coordinates (the top
 * layer's): the math of the scripted placement in anchorFallback.ts, for
 * browsers without CSS anchor positioning.
 */
export function popoverPlacement(
	trigger: { left: number; top: number; right: number; bottom: number },
	popover: { width: number; height: number },
	viewport: { width: number; height: number },
	{ side = "bottom", align = "start", gap = 4, keepInView = false }: PlacementOptions = {},
): { top: number; left: number } {
	const below = trigger.bottom + gap;
	const above = trigger.top - popover.height - gap;
	const left = align === "end" ? trigger.right - popover.width : trigger.left;
	if (!keepInView) {
		return { top: Math.max(gap, side === "bottom" ? below : above), left: Math.max(gap, left) };
	}
	const fitsBelow = below + popover.height <= viewport.height - EDGE;
	return {
		top: side === "bottom" && fitsBelow ? below : Math.max(EDGE, above),
		left: Math.max(EDGE, Math.min(left, viewport.width - popover.width - EDGE)),
	};
}
