import { reflowChartRows } from "#lib/utils/reflowChartRows.js";
import { repairChordSpellings } from "#lib/utils/repairChordSpellings.js";
import { repairLeadingHolds } from "#lib/utils/repairLeadingHolds.js";
import { repairRehearsalCells } from "#lib/utils/repairRehearsalCells.js";
import { repairRepeatLines } from "#lib/utils/repairRepeatLines.js";

/**
 * A score's read with the reader's known slips repaired: rehearsal marks in
 * cells of their own, repeats and endings on lines of their own, holds
 * before any chord as N.C., stacked chord spellings as barmark reads them,
 * and the rows reflowed. The app repairs a read on the way out, a stored
 * one too (src/lib/server/aiDetect.ts), so what is kept in `chart_read` may
 * be the raw text of an older read: `bun run db:chart-check` judges a read
 * through this, as the app would use it.
 */
export function repairChartRead(text: string): string {
	return reflowChartRows(
		repairChordSpellings(repairLeadingHolds(repairRepeatLines(repairRehearsalCells(text)))),
	);
}
