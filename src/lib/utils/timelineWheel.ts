/** Pixels a "line" of wheel is taken for (deltaMode 1, Firefox with a mouse). */
const LINE_PX = 16;

/**
 * What a wheel event over the stem player's rows does (docs/stem-engine.md
 * "Zoom"): with ⌘ or Ctrl over the lanes (`over`), zoom a step in (wheel
 * away) or out, as in Dawn; zoomed in, a sideways swipe (or a Shift-wheel)
 * pans by its pixels. Anything else (a plain wheel, the browser's ⌘-wheel
 * page zoom beside the lanes) is left to the browser: null.
 */
export function timelineWheel(e: {
	deltaX: number;
	deltaY: number;
	deltaMode: number;
	shiftKey: boolean;
	/** ⌘ or Ctrl held. */
	zoomKey: boolean;
	/** The pointer is over the lanes' columns. */
	over: boolean;
	/** The player is zoomed in (there is somewhere to pan). */
	zoomed: boolean;
}): { zoom: number } | { pan: number } | null {
	if (!e.over) return null;
	if (e.zoomKey) return { zoom: e.deltaY < 0 ? 1 : -1 };
	if (!e.zoomed) return null;
	const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
	if (!sideways) return null;
	return { pan: e.deltaMode === 1 ? sideways * LINE_PX : sideways };
}
