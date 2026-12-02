import { parseChart } from "barmark";

/**
 * A barmark chart's bar numbers by play position, as its grid shows them
 * by default ("As written"): `[index - 1]` is the number on the page of the
 * bar played `index`-th (barmark's `PlayedBar`), so a repeat or a D.C. reads
 * its bars again under their own numbers. For showing a bar from a chart's
 * timing map, whose entries count play positions (GitHub issue #16).
 *
 * A section played again by its heading alone is drawn again where that
 * heading stands, and since `@barmark/render` 0.23 its rows go on from the
 * count (issue #27): the number on the page is the bar's written number
 * plus the `pageShift` of the heading it plays under (grammar A.7), which
 * keeps the transport's bar readout on the numbers the chart shows. A
 * chart with no replayed section is numbered as written. Null when the
 * chart plays no bar.
 */
export function writtenBarsOf(markdown: string): number[] | null {
	const { bars, lines, sections } = parseChart(markdown);
	if (bars.length === 0) return null;
	const shiftAt = new Map<number, number>();
	for (const line of lines)
		if (line.kind === "section" && line.pageShift) shiftAt.set(line.line, line.pageShift);
	/** Each play position's shift: that of the heading whose pass plays it. */
	const shifts: number[] = [];
	for (const section of sections) {
		const shift = shiftAt.get(section.line);
		if (!shift || section.firstBar === null || section.lastBar === null) continue;
		for (let i = section.firstBar; i <= section.lastBar; i++) shifts[i - 1] = shift;
	}
	const written: number[] = [];
	for (const bar of bars) written[bar.index - 1] = bar.written + (shifts[bar.index - 1] ?? 0);
	return written;
}
