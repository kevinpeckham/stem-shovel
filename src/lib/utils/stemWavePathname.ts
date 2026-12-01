/**
 * The Blob pathname of a rendition's detail peaks (constants/stemWave.ts):
 * the rendition's own with `.wave` for its extension, so each render's
 * stamp gives its peaks a new URL too (Blob serves a 30-day cache header).
 */
export function stemWavePathname(playbackPathname: string): string {
	return `${playbackPathname.replace(/\.[a-z0-9]+$/i, "")}.wave`;
}
