/**
 * Where Play starts when a stretch of the song loops (the stem engine's
 * region: the selection with Loop on, docs/stem-engine.md "Loop"): the
 * playhead when it is inside the stretch, the stretch's start from
 * anywhere else, its own end included. Nothing looping, the playhead.
 */
export function loopPlayStart(
	position: number,
	region: { start: number; end: number } | null,
): number {
	if (!region) return position;
	return position < region.start || position >= region.end ? region.start : position;
}
