import { chartHash, type TimingMap } from "@barmark/sync";
import { parseChart } from "barmark";
import { barGrid, type BarGrid } from "#lib/audio/measures.js";
import type { SongChange } from "#lib/val/SongChangeSchema.js";

/** The song's time signatures as a grid's meters, 4/4 from 0:00 when it has none. */
function metersOf(changes: SongChange[]): BarGrid["meters"] {
	const meters = changes
		.filter((c) => c.kind === "meter")
		.map((c) => ({ start: c.start, beatsPerBar: Number(c.value.split("/")[0]) }))
		.filter((m) => Number.isFinite(m.beatsPerBar) && m.beatsPerBar > 0);
	return meters.length > 0 ? meters : [{ start: 0, beatsPerBar: 4 }];
}

/**
 * The bar grid a chart's timing map makes (docs/audio-engine.md, "The timing
 * map"): one tempo per entry, the bar's beats over its span (to the next
 * entry's start; for the last, its own `end` or the map's), so every bar
 * line lands on an entry's start. The meters are the song's time signature
 * changes (4/4 without any). Entries count in recording order, a repeat's
 * bars again: the transport counts where the cursor is, never the chart's
 * written numbers (Kevin, 2026-12-07; `BarGrid.written` before). The beat
 * onsets are not used.
 *
 * Bar 1 is at the first entry's start, unless the chart opens with a
 * pickup: then bar 1 is the first full bar (the second entry) and the
 * pickup counts as bar 0, as anything before bar 1 does, which is also the
 * number the chart's grid gives it. The pickup holds the beats the chart
 * writes for it (its share of the bar after it), so a one-beat pickup reads
 * as beat 4 of bar 0 and a lead-in before it counts back at the pickup's
 * own tempo; a full bar's beats over its short span would race the count
 * (found in a browser, 2026-12-07). That needs the chart's text, and only
 * when the map was built for that very chart (its hash).
 *
 * A bar the chart writes a length of its own for (`[2/4]` in 4/4) holds
 * that share of the song's beats too, each time it is played, with a
 * meter of its own from its start to the next bar's: a full bar's beats
 * over its short span raced the count the same way (the bar numbers were
 * right, the beats were not). Only where the share is a whole number of
 * the song's beats; a time signature the chart changes for good (`time:`)
 * is the song's meter changes' to say, as before. Null for an empty map
 * or a span that is not positive.
 */
export function barGridOfTiming(
	map: TimingMap,
	changes: SongChange[],
	chartMarkdown?: string | null,
): BarGrid | null {
	const spans = spansOf(map);
	if (!spans) return null;
	const first = spans[0]!.start;
	const meters = metersOf(changes);
	// The first meter holds from the first bar played: a meter whose start falls after it (a repaired bar 1
	// a few ms before 0:00, the song's 4/4 at 0:00) would read as a new bar to `barAt`.
	if (meters[0]!.start > first) meters[0] = { ...meters[0]!, start: first };
	const chart = chartOf(map, chartMarkdown);
	const pickup = pickupShare(chart);
	const shares = ownLengths(chart);
	const tempos: BarGrid["tempos"] = [];
	/** The bars of a length of their own: their span and their beats. */
	const odd: OwnLength[] = [];
	spans.forEach(({ start, stop, bar }, i) => {
		const full = (meters.findLast((m) => start >= m.start) ?? meters[0]!).beatsPerBar;
		const isPickup = i === 0 && pickup !== null;
		const own = isPickup ? null : ownBeats(full, shares.get(bar));
		if (own !== null) odd.push({ start, stop, beats: own });
		const beats = own ?? (isPickup ? full * pickup : full);
		tempos.push({ start, bpm: (beats * 60) / (stop - start) });
	});
	const afterPickup = pickup !== null ? spans[1]?.start : undefined;
	return { tempos, meters: withOwnLengths(meters, odd), startAt: afterPickup ?? first };
}

/** A bar of a length of its own: its span in the recording and the beats it holds. */
interface OwnLength {
	start: number;
	stop: number;
	beats: number;
}

/**
 * Each entry's span: to the next entry's start, so its bar line lands
 * there (a held bar's own `end` matters only for the last, which else runs
 * to the map's). Null for an empty map or a span that is not positive.
 */
function spansOf(map: TimingMap): { start: number; stop: number; bar: number }[] | null {
	const spans = map.bars.map((entry, i) => ({
		start: entry.start,
		stop: map.bars[i + 1]?.start ?? entry.end ?? map.end,
		bar: entry.bar,
	}));
	const sound = spans.every((s) => Number.isFinite(s.stop - s.start) && s.stop > s.start);
	return spans.length > 0 && sound ? spans : null;
}

/**
 * The beats of a bar that is `share` of a full one, when that is a whole
 * number of at least one and not the full bar's own (a third of six is
 * 2.0000000000000004, so within rounding); else null: the bar keeps a
 * full bar's beats.
 */
function ownBeats(full: number, share: number | undefined): number | null {
	if (share === undefined) return null;
	const whole = Math.round(full * share);
	return whole >= 1 && whole !== full && Math.abs(full * share - whole) < 1e-9 ? whole : null;
}

/**
 * The song's meters with each bar of a length of its own given its beats
 * from its start, and the song's meter again from the next bar's (unless
 * that one is of its own length too). A song meter change inside such a
 * bar waits for the bar's end, where the meter in force is read again.
 */
function withOwnLengths(meters: BarGrid["meters"], odd: OwnLength[]): BarGrid["meters"] {
	if (odd.length === 0) return meters;
	const inOdd = (t: number) => odd.some((o) => t > o.start && t < o.stop);
	const set = new Map<number, BarGrid["meters"][number]>();
	for (const m of meters) if (!inOdd(m.start)) set.set(m.start, m);
	for (const o of odd) {
		const after = meters.findLast((m) => o.stop >= m.start) ?? meters[0]!;
		// The song's meter again at the bar's end; a bar of its own length that starts there writes over it below.
		set.set(o.stop, { ...after, start: o.stop });
	}
	for (const o of odd) {
		const during = meters.findLast((m) => o.start >= m.start) ?? meters[0]!;
		set.set(o.start, { ...during, start: o.start, beatsPerBar: o.beats });
	}
	return [...set.values()].sort((x, y) => x.start - y.start);
}

/** The chart the map was built for, parsed: null for no text or another chart's (its hash). */
function chartOf(map: TimingMap, chartMarkdown: string | null | undefined) {
	if (!chartMarkdown || chartHash(chartMarkdown) !== map.chart.hash) return null;
	return parseChart(chartMarkdown);
}

/**
 * Each played bar the chart writes a length of its own for, by its index
 * (a timing entry's `bar`): the length as a share of the bar its time
 * signature gives, a half for `[2/4]` in 4/4.
 */
function ownLengths(chart: ReturnType<typeof chartOf>): Map<number, number> {
	const shares = new Map<number, number>();
	for (const bar of chart?.bars ?? []) {
		if (!bar.time) continue;
		const share = bar.meter.n / bar.meter.d / (bar.time.n / bar.time.d);
		if (Number.isFinite(share) && share > 0 && share !== 1) shares.set(bar.index, share);
	}
	return shares;
}

/**
 * When the map's first entry is a pickup (the chart the map was built for
 * opens with one), the pickup's length as a share of the bar after it: a
 * quarter for `[1/4]` into 4/4, a third for `[2/8]` into 6/8. Null for
 * another chart's text, none, or a chart with no pickup.
 */
function pickupShare(parse: ReturnType<typeof chartOf>): number | null {
	if (!parse?.pickup) return null;
	const [short, full] = parse.bars;
	const share = short && full ? short.meter.n / short.meter.d / (full.meter.n / full.meter.d) : 1;
	// A pickup is shorter than the bar after it by the grammar (2.4); anything else keeps a full bar's beats.
	return Number.isFinite(share) && share > 0 && share < 1 ? share : 1;
}

/** The player's grid for a song: its timing map's when it has one and follows it (falling back when the map makes none; the chart's text says whether it opens with a pickup), else the declared tempo's. */
export function songGrid(
	changes: SongChange[],
	startAt: number | null,
	timing: TimingMap | null,
	useTiming: boolean,
	chartMarkdown?: string | null,
): BarGrid | null {
	return useTiming && timing
		? (barGridOfTiming(timing, changes, chartMarkdown) ?? barGrid(changes, startAt))
		: barGrid(changes, startAt);
}
