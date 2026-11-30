/**
 * The seconds of a song a zoomed stem player shows (docs/stem-engine.md
 * "Zoom"): from `start` for `width` pixels at `pxPerSecond`, the start
 * kept inside the song. Null (the whole song, today's view) at fit
 * (`pxPerSecond` null), before the lanes are measured, without a song, or
 * when the zoom would show the whole song anyway.
 */
export function viewWindow(
	start: number,
	pxPerSecond: number | null,
	width: number,
	duration: number,
): { start: number; end: number } | null {
	if (pxPerSecond === null || width <= 0 || duration <= 0) return null;
	const span = width / pxPerSecond;
	if (span >= duration) return null;
	const from = Math.min(duration - span, Math.max(0, start));
	return { start: from, end: from + span };
}
