/**
 * A zoom (pixels per second) moved `steps` steps of `factor` in (positive)
 * or out (negative), kept within `min`..`max`: Dawn's and the stem
 * player's zoom buttons and ⌘/Ctrl-wheel (constants/timelineZoom.ts).
 */
export function stepZoom(
	value: number,
	steps: number,
	factor: number,
	min: number,
	max: number,
): number {
	return Math.min(max, Math.max(min, value * factor ** steps));
}
