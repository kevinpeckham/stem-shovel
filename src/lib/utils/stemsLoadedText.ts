/**
 * Dawn's notice once a song's stems have come in as a new Dawn song and
 * their audio is loaded: how many loaded, and how many could not be (a
 * file that would not fetch or decode; its clip says "not loaded").
 */
export function stemsLoadedText(stems: number, failed: number): string {
	const noun = stems === 1 ? "stem" : "stems";
	if (failed <= 0) return `${stems} ${noun} loaded`;
	if (failed >= stems)
		return stems === 1
			? "The stem could not be loaded"
			: `None of the ${stems} stems could be loaded`;
	return `${stems - failed} of ${stems} stems loaded; ${failed} could not be loaded`;
}
