/**
 * The item after `current` in a list, or the one before it, going round
 * the ends; the first when `current` is not in the list. What a pair of
 * arrows does to a setting with a fixed set of values (the Palette's
 * middle: docs/chord-player.md, "The middle's view arrows").
 */
export function stepThrough<T>(list: readonly T[], current: T, by: 1 | -1): T {
	const at = list.indexOf(current);
	if (at < 0) return list[0]!;
	return list[(at + by + list.length) % list.length]!;
}
