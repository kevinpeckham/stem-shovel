import { LANE_SWIPE_SLOP_PX } from "#lib/constants/timelineZoom.js";

/** A finger down on the zoomed lanes: where it landed, the second the view started at then, and whether the drag has become a pan. */
export interface LaneSwipe {
	x: number;
	y: number;
	start: number;
	panning: boolean;
}

/**
 * Where a finger's drag over the stem player's zoomed lanes puts the view
 * (docs/stem-engine.md "Zoom"): the second the view should start at with
 * the finger now at `x`, `y`, the lanes showing `pxPerSecond`, so the
 * waveform stays under the finger. Null while the touch is not yet a
 * sideways drag: short of the slop it is a tap, which seeks, and a drag
 * more up or down than sideways scrolls the page. Once a pan (the caller
 * sets `panning` on the first answer) it stays one wherever the finger goes.
 */
export function laneSwipeStart(
	swipe: LaneSwipe,
	x: number,
	y: number,
	pxPerSecond: number,
): number | null {
	const dx = x - swipe.x;
	const sideways = Math.abs(dx) >= LANE_SWIPE_SLOP_PX && Math.abs(dx) > Math.abs(y - swipe.y);
	return swipe.panning || sideways ? swipe.start - dx / pxPerSecond : null;
}
