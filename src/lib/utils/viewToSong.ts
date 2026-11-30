/**
 * A fraction of a lane's width (a click's x) as a fraction of the song,
 * when the lane shows only the stretch `from`..`to` of it (the stem
 * player zoomed, docs/stem-engine.md "Zoom"); without a view the lane is
 * the whole song.
 */
export function viewToSong(fraction: number, view: { from: number; to: number } | null): number {
	if (!view) return fraction;
	return view.from + fraction * (view.to - view.from);
}
