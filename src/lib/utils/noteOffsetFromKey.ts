/**
 * Notes mode's pitch for a wedge (docs/chord-player.md, "The notes rise
 * along the row"): its semitones from the key's own note, by its distance
 * clockwise from the key (0 to 11). On the arch the notes rise from the
 * arch's left end to its right, five semitones under the key's note up to
 * five over it, and the note the arch leaves out (the tritone) is the
 * next one up. On the circle they rise clockwise from the key all the way
 * round. So the note after B is the C above it, never the C below
 * (Kevin).
 */
export function noteOffsetFromKey(position: number, layout: "arch" | "circle"): number {
	return layout === "arch" && position > 6 ? position - 12 : position;
}
