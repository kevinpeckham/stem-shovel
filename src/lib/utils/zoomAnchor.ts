/**
 * Where a timeline must be scrolled to (pixels from its start) so that
 * `seconds` stays `offsetPx` into the view at `pxPerSecond`: a ⌘/Ctrl-wheel
 * zoom keeps the second under the pointer where it is (Dawn, the stem
 * player). May be negative near the start; the caller clamps.
 */
export function zoomAnchor(seconds: number, offsetPx: number, pxPerSecond: number): number {
	return seconds * pxPerSecond - offsetPx;
}
