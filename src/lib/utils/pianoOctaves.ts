/**
 * How many octaves the piano's keyboard shows, lying down, for the width
 * its board has (docs/piano.md, "A fourth octave"): two on a narrow
 * one, three from 720 px, and four on a large screen, from 1160 px, where
 * a white key is still 40 px wide (29 of them in four octaves and the C
 * above). The keyboard always starts at the same C, so the fourth octave
 * is the one above.
 */
export function pianoOctaves(width: number): number {
	if (width >= 1160) return 4;
	return width >= 720 ? 3 : 2;
}
