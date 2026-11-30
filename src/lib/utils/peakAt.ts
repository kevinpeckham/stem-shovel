/**
 * The stored peak (audio/peaks.ts: max-abs per bin over a file's length)
 * at `fraction` of the file: the bin that holds it, the last at the end,
 * silence before the start and without peaks. What a waveform draws from
 * when the audio is not decoded (Dawn's clips before their source decodes,
 * a streamed stem's row).
 */
export function peakAt(peaks: ArrayLike<number>, fraction: number): number {
	const n = peaks.length;
	if (n === 0) return 0;
	return peaks[Math.min(n - 1, Math.floor(fraction * n))] ?? 0;
}
