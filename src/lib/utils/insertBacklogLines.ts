const HEADING = "## From feature requests";

/**
 * docs/backlog.md with the report triage's lines added at the end of its
 * "## From feature requests" section (the heading made at the end of the
 * file when it is missing). A request whose id the file already names
 * (`request \`<id>\``, anywhere) is left out, so a rerun or a moved line
 * never adds it twice. Returns the new text and the ids actually added.
 */
export function insertBacklogLines(
	markdown: string,
	entries: { id: string; line: string }[],
): { markdown: string; added: string[] } {
	const fresh = entries.filter((e) => !markdown.includes(`request \`${e.id}\``));
	if (fresh.length === 0) return { markdown, added: [] };
	const added = fresh.map((e) => e.id);
	const newLines = fresh.map((e) => e.line);
	const lines = markdown.split("\n");
	const h = lines.findIndex((l) => l.trimEnd() === HEADING);
	if (h < 0) {
		const base =
			markdown.trim() === "" ? "" : markdown.endsWith("\n") ? `${markdown}\n` : `${markdown}\n\n`;
		return { markdown: `${base}${HEADING}\n\n${newLines.join("\n")}\n`, added };
	}
	let end = lines.findIndex((l, i) => i > h && /^#{1,6}\s/.test(l));
	if (end < 0) end = lines.length;
	let last = end - 1;
	while (last > h && lines[last].trim() === "") last--;
	if (last === h) lines.splice(h + 1, 0, "", ...newLines);
	else lines.splice(last + 1, 0, ...newLines);
	return { markdown: lines.join("\n"), added };
}
