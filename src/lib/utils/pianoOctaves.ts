/**
 * How many octaves the piano's keyboard shows, lying down, for the width
 * its board has (docs/piano.md, "A fourth octave"): two on a narrow one,
 * three from 720 px, and four on a large screen, from 1280 px (Kevin,
 * 2026-12-09; 1160 px, where a white key is 40 px, was too soon). The
 * fourth octave is the one below (`pianoKeyLayout`).
 */
export function pianoOctaves(width: number): number {
	if (width >= 1280) return 4;
	return width >= 720 ? 3 : 2;
}
