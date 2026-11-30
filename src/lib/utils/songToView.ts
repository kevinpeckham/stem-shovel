/**
 * A fraction of the song (a playhead, a loop's edge, a marker) as a
 * fraction of a lane that shows only `from`..`to` of it: viewToSong's
 * inverse. Outside the view it falls outside 0..1 (the lane clips it);
 * without a view it is the fraction itself, exactly.
 */
export function songToView(fraction: number, view: { from: number; to: number } | null): number {
	if (!view) return fraction;
	return (fraction - view.from) / (view.to - view.from);
}
