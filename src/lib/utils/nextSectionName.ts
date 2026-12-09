/**
 * The name a new row of the song settings' Sections tab starts with, given
 * the rows already there: "Intro" for a song's first, then the row's own
 * place ("Section 2", "Section 3"), past any number already taken. A real
 * name, so the row can be saved as it comes; before, the field was empty
 * over a grey hint that read "Intro", which looked like a name and saved
 * as none (a request of 2026-09-28).
 */
export function nextSectionName(names: readonly string[]): string {
	if (names.length === 0) return "Intro";
	const taken = new Set(names.map((n) => n.trim().toLowerCase()));
	let place = names.length + 1;
	while (taken.has(`section ${place}`)) place++;
	return `Section ${place}`;
}
