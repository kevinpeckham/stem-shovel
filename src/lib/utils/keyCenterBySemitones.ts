/**
 * The key center (a place on the circle of fifths, 0 = C, clockwise)
 * some semitones up or down from another: the Palette's Key buttons and
 * arrow keys step through the keys in rising order (docs/chord-player.md,
 * "The key in rising order"), while the key center itself stays a place
 * on the circle. A semitone is seven fifths, octaves aside.
 */
export function keyCenterBySemitones(index: number, semitones: number): number {
	return (((index + 7 * semitones) % 12) + 12) % 12;
}
