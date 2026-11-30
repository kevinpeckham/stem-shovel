import type { SongChange } from "#lib/val/SongChangeSchema.js";
import { barmarkKey } from "./barmarkKey";
import type { ChordsKey, KeySetByApp } from "./songKeyReads";

const round = (seconds: number) => Math.round(seconds * 10_000) / 10_000;
const same = (a: { start: number; value: string }[], b: { start: number; value: string }[]) =>
	a.length === b.length &&
	a.every((k, i) => round(k.start) === round(b[i]!.start) && k.value === b[i]!.value);

/**
 * A song's changes with the chords' key in place of the key the app set
 * before, and what the app has now set; null when nothing is to be
 * written. The chords' key takes the place of a key only while nobody has
 * typed one: the song's key rows still equal what the app itself last set
 * (`keySet`; a song whose key the app never set is left alone), the read is
 * sure, and it differs from what is there. Tempo and time signature rows
 * are kept; the keys are spelled as a song's settings spell them
 * (`barmarkKey`).
 */
export function changesWithChordsKey(
	changes: SongChange[],
	keySet: KeySetByApp | null | undefined,
	read: Pick<ChordsKey, "keys" | "source" | "sure">,
): { changes: SongChange[]; keySet: KeySetByApp } | null {
	if (!keySet || !read.sure || read.keys.length === 0) return null;
	const byStart = (a: { start: number }, b: { start: number }) => a.start - b.start;
	const current = changes.filter((c) => c.kind === "key").sort(byStart);
	if (!same(current, [...keySet.keys].sort(byStart))) return null;
	const keys = read.keys
		.map((k) => ({ start: round(k.start), value: barmarkKey(k.value) }))
		.sort(byStart);
	if (same(current, keys)) return null;
	return {
		changes: [
			...changes.filter((c) => c.kind !== "key"),
			...keys.map((k) => ({ kind: "key" as const, ...k })),
		].sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind)),
		keySet: { source: read.source, keys },
	};
}
