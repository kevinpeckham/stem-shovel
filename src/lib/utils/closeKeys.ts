/**
 * Sounding notes (MIDI) brought together for a small keyboard, as
 * semitones up from a C: the lowest where it sits in its octave, every
 * other note once, in the octave above it. What the Palette's piano
 * readout lights when there is no one chord to name (single notes, two
 * chords held at once; docs/chord-player.md, "The readout as a piano
 * chord").
 */
export function closeKeys(midis: number[]): number[] {
	if (midis.length === 0) return [];
	const low = Math.min(...midis);
	const bass = low % 12;
	return [...new Set(midis.map((midi) => bass + ((midi - low) % 12)))].sort((a, b) => a - b);
}
