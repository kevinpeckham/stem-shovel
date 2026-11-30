import { followScroll } from "./followScroll";

/**
 * The stem player keeping its playhead in view when zoomed
 * (docs/stem-engine.md "Zoom"): Dawn's page turn (followScroll) over the
 * seconds in `view`, `width` pixels wide, but never against the listener.
 * While their hand is on the scroll (`held`) nothing follows and following
 * stops; once they have scrolled away it stays off until the playhead is
 * back in view. Returns the new start in seconds (null: leave it) and
 * whether the view follows from now on.
 */
export function followPlayhead(
	position: number,
	view: { start: number; end: number },
	width: number,
	state: { following: boolean; held: boolean },
): { start: number | null; following: boolean } {
	if (state.held) return { start: null, following: false };
	const pps = width / (view.end - view.start);
	const x = position * pps;
	const left = view.start * pps;
	if (!state.following) return { start: null, following: x >= left && x <= left + width };
	const next = followScroll(x, left, width);
	return { start: next === null ? null : next / pps, following: true };
}
