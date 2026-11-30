import { FOLLOW_EDGE_PX, FOLLOW_LEAD_PX } from "#lib/constants/timelineZoom.js";

/**
 * Keeping a running playhead in view (Dawn, the stem player): with the
 * playhead `x` pixels into the timeline and the view showing `visible`
 * pixels from `left`, the new scroll offset when the page must turn (the
 * playhead left of the view, or within the edge margin of its right) so
 * the playhead lands a little way in; null while it is comfortably inside.
 */
export function followScroll(x: number, left: number, visible: number): number | null {
	if (x < left || x > left + visible - FOLLOW_EDGE_PX) return Math.max(0, x - FOLLOW_LEAD_PX);
	return null;
}
