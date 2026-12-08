import { slippedBarLine, type BarGrid } from "#lib/audio/measures.js";

/** An editor row's position: the text as typed, as first shown, and the exact seconds behind what was shown. */
interface PositionRow {
	time: string;
	shown: string;
	seconds: number | null;
}

/**
 * "Snap to bars" in the song settings' editors: the rows with every start
 * that slipped a fraction of a beat off a bar line (`slippedBarLine`)
 * moved onto it, and how many moved. A row left alone is the same object;
 * a moved one reads as the song's own would (text and exact seconds), so
 * a save stores the bar line itself. `pos` is the editors' shared pair
 * (SongChanges' `rowSeconds` and `editPos`); `movable` leaves rows out
 * (the tempo and time signature rows, which make the grid). Nothing
 * moves without a grid.
 */
export function snapRowsToBars<R extends PositionRow>(
	rows: R[],
	grid: BarGrid | null,
	pos: { rowSeconds: (row: R) => number | null; editPos: (seconds: number) => string },
	movable: (row: R) => boolean = () => true,
): { rows: R[]; moved: number } {
	if (!grid) return { rows, moved: 0 };
	let moved = 0;
	const next = rows.map((row) => {
		const at = movable(row) ? pos.rowSeconds(row) : null;
		const line = at === null ? null : slippedBarLine(grid, at);
		if (line === null) return row;
		moved++;
		const text = pos.editPos(line);
		return { ...row, time: text, shown: text, seconds: line };
	});
	return { rows: moved ? next : rows, moved };
}
