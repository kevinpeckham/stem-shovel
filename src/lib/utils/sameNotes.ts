/** Whether two lists name the same keys (MIDI notes), in any order and however often each is listed. */
export function sameNotes(a: readonly number[], b: readonly number[]): boolean {
	const keys = new Set(a);
	const others = new Set(b);
	return keys.size === others.size && [...keys].every((n) => others.has(n));
}
