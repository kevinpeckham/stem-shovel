import { describe, expect, test } from "vite-plus/test";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import { changesWithChordsKey } from "./changesWithChordsKey";
import type { ChordsKey, KeySetByApp } from "./songKeyReads";

const detected: SongChange[] = [
	{ kind: "tempo", start: 0, value: "110" },
	{ kind: "key", start: 0, value: "B" },
	{ kind: "meter", start: 0, value: "3/4" },
];
const byStems: KeySetByApp = { source: "stems", keys: [{ start: 0, value: "B" }] };
const read = (over: Partial<ChordsKey> = {}): Pick<ChordsKey, "keys" | "source" | "sure"> => ({
	keys: [{ start: 0, value: "E major" }],
	source: "chords",
	sure: true,
	...over,
});

describe("changesWithChordsKey", () => {
	test("a key the app set from the stems, untouched since, gives way to the chords' key; tempo and meter stay", () => {
		expect(changesWithChordsKey(detected, byStems, read())).toEqual({
			changes: [
				{ kind: "key", start: 0, value: "E" },
				{ kind: "meter", start: 0, value: "3/4" },
				{ kind: "tempo", start: 0, value: "110" },
			],
			keySet: { source: "chords", keys: [{ start: 0, value: "E" }] },
		});
	});

	test("the stems' false key changes go, and the chords' own changes come, each spelled as a song's settings spell a key", () => {
		const changes: SongChange[] = [
			...detected,
			{ kind: "key", start: 100, value: "G#m" },
			{ kind: "key", start: 150, value: "B" },
		];
		const set: KeySetByApp = {
			source: "stems",
			keys: [
				{ start: 0, value: "B" },
				{ start: 100, value: "G#m" },
				{ start: 150, value: "B" },
			],
		};
		const next = changesWithChordsKey(
			changes,
			set,
			read({
				source: "chords-ai",
				keys: [
					{ start: 0, value: "A major" },
					{ start: 100, value: "B♭ minor" },
				],
			}),
		);
		expect(next?.changes.filter((c) => c.kind === "key")).toEqual([
			{ kind: "key", start: 0, value: "A" },
			{ kind: "key", start: 100, value: "Bbm" },
		]);
		expect(next?.keySet.source).toBe("chords-ai");
	});

	test("a key a member typed is theirs: the song's key rows no longer equal what the app set", () => {
		const typed = detected.map((c) => (c.kind === "key" ? { ...c, value: "D" } : c));
		expect(changesWithChordsKey(typed, byStems, read())).toBeNull();
		// A key change added by hand counts as much as one retyped.
		expect(
			changesWithChordsKey([...detected, { kind: "key", start: 60, value: "C" }], byStems, read()),
		).toBeNull();
	});

	test("a song whose key the app never set is left alone", () => {
		expect(changesWithChordsKey(detected, null, read())).toBeNull();
	});

	test("the stems heard no key and nobody typed one: the chords' key fills it", () => {
		const noKey = detected.filter((c) => c.kind !== "key");
		expect(
			changesWithChordsKey(noKey, { source: "stems", keys: [] }, read())?.changes,
		).toContainEqual({ kind: "key", start: 0, value: "E" });
	});

	test("an unsure read, or one with no key, replaces nothing", () => {
		expect(changesWithChordsKey(detected, byStems, read({ sure: false }))).toBeNull();
		expect(changesWithChordsKey(detected, byStems, read({ keys: [] }))).toBeNull();
	});

	test("the chords agree with the key already there: nothing to write", () => {
		expect(
			changesWithChordsKey(detected, byStems, read({ keys: [{ start: 0, value: "B major" }] })),
		).toBeNull();
	});
});
