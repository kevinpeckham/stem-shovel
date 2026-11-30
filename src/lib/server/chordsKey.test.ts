import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { ChordminiRuns } from "#lib/utils/chordminiRuns.js";

/**
 * The chords' key on the server: the rule on the stored runs, the model
 * where the rule is unsure, the read stored, and the song's key replaced
 * only while it is still the one the app set. Data and the AI call are
 * spies.
 */
const h = vi.hoisted(() => ({
	data: {
		songForChordsKey: vi.fn(),
		setSongKeyChords: vi.fn(async () => {}),
		replaceSongKey: vi.fn(async () => true),
	},
	ai: {
		aiAvailable: vi.fn(() => true),
		keyFromChordsWithAi: vi.fn(),
		KEY_FROM_CHORDS_MODEL: "test/model",
	},
}));
vi.mock("#lib/server/data.js", () => h.data);
vi.mock("#lib/server/aiDetect.js", () => h.ai);

const { applyChordsKey, chordsKeyFor, readChordsKey } = await import("./chordsKey");

const FRAME_SEC = 0.5;
function runs(chords: [string, number][], times: number): ChordminiRuns {
	const out: ChordminiRuns["runs"] = [];
	let at = 0;
	for (let n = 0; n < times; n++)
		for (const [label, seconds] of chords) {
			const frames = seconds / FRAME_SEC;
			out.push({ start: at, end: at + frames, label, chord: label });
			at += frames;
		}
	return { version: "test", frameSec: FRAME_SEC, frames: at, runs: out };
}
/** Clearly E major: E half the time. */
const CLEAR = runs(
	[
		["E", 8],
		["B", 4],
		["A", 4],
	],
	8,
);
/** C major or A minor: I, IV, V and vi held alike. */
const LEVEL = runs(
	[
		["C", 2],
		["F", 2],
		["G", 2],
		["A:min", 2],
	],
	15,
);
const SONG = {
	id: "song-1",
	accountId: "acct-1",
	noAi: false,
	project: { noAi: false },
	changes: [
		{ kind: "tempo" as const, start: 0, value: "110" },
		{ kind: "key" as const, start: 0, value: "B" },
	],
	keySet: { source: "stems" as const, keys: [{ start: 0, value: "B" }] },
	keyChords: null,
	chordsJson: CLEAR,
	chordsKey: "mix-1",
	mixKey: "mix-1",
};
const who = { userId: null, songId: "song-1" };

beforeEach(() => {
	vi.clearAllMocks();
	h.ai.aiAvailable.mockReturnValue(true);
	h.data.replaceSongKey.mockResolvedValue(true);
	h.data.songForChordsKey.mockResolvedValue(SONG);
});

describe("readChordsKey", () => {
	test("a clear rule is taken at its word: the model is not asked", async () => {
		const read = await readChordsKey(CLEAR, "mix-1", who);
		expect(read).toMatchObject({
			mix: "mix-1",
			keys: [{ start: 0, value: "E major" }],
			source: "chords",
			sure: true,
			ai: null,
		});
		expect(h.ai.keyFromChordsWithAi).not.toHaveBeenCalled();
	});

	test("an unsure rule asks the model, whose answer is the key", async () => {
		h.ai.keyFromChordsWithAi.mockResolvedValue({
			keys: [{ start: 0, value: "C major" }],
			error: null,
		});
		const read = await readChordsKey(LEVEL, "mix-1", who);
		expect(h.ai.keyFromChordsWithAi).toHaveBeenCalledWith(LEVEL, who);
		expect(read).toMatchObject({
			keys: [{ start: 0, value: "C major" }],
			source: "chords-ai",
			sure: true,
			ai: { model: "test/model", keys: [{ start: 0, value: "C major" }], error: null },
		});
		expect(read?.rule.margin).toBeLessThan(0.1);
	});

	test("an unsure rule with no model at hand stays unsure, the rule's keys as its best guess", async () => {
		h.ai.aiAvailable.mockReturnValue(false);
		const read = await readChordsKey(LEVEL, "mix-1", who);
		expect(read).toMatchObject({ source: "chords", sure: false, ai: null });
		expect(read?.keys).toHaveLength(1);
		expect(h.ai.keyFromChordsWithAi).not.toHaveBeenCalled();
	});

	test("a model that fails or answers nonsense leaves the read unsure, with the reason kept", async () => {
		h.ai.keyFromChordsWithAi.mockRejectedValue(new Error("gateway down"));
		expect(await readChordsKey(LEVEL, "mix-1", who)).toMatchObject({
			source: "chords",
			sure: false,
			ai: { keys: null, error: "gateway down" },
		});
		h.ai.keyFromChordsWithAi.mockResolvedValue({ keys: null, error: "no JSON in the answer" });
		expect(await readChordsKey(LEVEL, "mix-1", who)).toMatchObject({
			sure: false,
			ai: { keys: null, error: "no JSON in the answer" },
		});
	});

	test("runs with no chords give no read", async () => {
		expect(await readChordsKey(runs([["N", 30]], 1), "mix-1", who)).toBeNull();
	});
});

describe("applyChordsKey", () => {
	test("the read is stored, and takes the place of the key the app set from the stems", async () => {
		await expect(applyChordsKey("song-1")).resolves.toBe("replaced");
		expect(h.data.setSongKeyChords).toHaveBeenCalledWith(
			"song-1",
			expect.objectContaining({ mix: "mix-1", keys: [{ start: 0, value: "E major" }] }),
		);
		expect(h.data.replaceSongKey).toHaveBeenCalledWith(
			"song-1",
			SONG.changes,
			[
				{ kind: "key", start: 0, value: "E" },
				{ kind: "tempo", start: 0, value: "110" },
			],
			{ source: "chords", keys: [{ start: 0, value: "E" }] },
		);
	});

	test("a key a member typed is kept; the read is still stored for Scan stems", async () => {
		h.data.songForChordsKey.mockResolvedValue({
			...SONG,
			changes: [{ kind: "key", start: 0, value: "D" }],
		});
		await expect(applyChordsKey("song-1")).resolves.toBe("kept");
		expect(h.data.setSongKeyChords).toHaveBeenCalled();
		expect(h.data.replaceSongKey).not.toHaveBeenCalled();
	});

	test("the song's changes moved while the key was read: nothing is overwritten", async () => {
		h.data.replaceSongKey.mockResolvedValue(false);
		await expect(applyChordsKey("song-1")).resolves.toBe("kept");
	});

	test("an unsure read replaces nothing", async () => {
		h.ai.aiAvailable.mockReturnValue(false);
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, chordsJson: LEVEL });
		await expect(applyChordsKey("song-1")).resolves.toBe("kept");
		expect(h.data.replaceSongKey).not.toHaveBeenCalled();
	});

	test("no chords, or a song or project marked no AI: nothing is read", async () => {
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, chordsJson: null });
		await expect(applyChordsKey("song-1")).resolves.toBe("none");
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, project: { noAi: true } });
		await expect(applyChordsKey("song-1")).resolves.toBe("none");
		h.data.songForChordsKey.mockResolvedValue(undefined);
		await expect(applyChordsKey("song-1")).resolves.toBe("none");
		expect(h.data.setSongKeyChords).not.toHaveBeenCalled();
	});
});

describe("chordsKeyFor", () => {
	test("the stored read, when it is for the chords of the song's current mix", async () => {
		const stored = { mix: "mix-1", keys: [{ start: 0, value: "E major" }], sure: true };
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, keyChords: stored });
		await expect(chordsKeyFor("acct-1", "song-1", "u1")).resolves.toBe(stored);
		expect(h.data.setSongKeyChords).not.toHaveBeenCalled();
	});

	test("a song read before the key was kept: read now, as the member who asked, and stored", async () => {
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, chordsJson: LEVEL });
		h.ai.keyFromChordsWithAi.mockResolvedValue({
			keys: [{ start: 0, value: "C major" }],
			error: null,
		});
		const read = await chordsKeyFor("acct-1", "song-1", "u1");
		expect(read).toMatchObject({ source: "chords-ai", keys: [{ start: 0, value: "C major" }] });
		expect(h.ai.keyFromChordsWithAi).toHaveBeenCalledWith(LEVEL, {
			userId: "u1",
			songId: "song-1",
		});
		expect(h.data.setSongKeyChords).toHaveBeenCalledWith("song-1", read);
		// Scan stems offers; it does not replace by itself.
		expect(h.data.replaceSongKey).not.toHaveBeenCalled();
	});

	test("null when the chords are behind the mix, the song is another account's, or it is marked no AI", async () => {
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, chordsKey: "mix-0" });
		await expect(chordsKeyFor("acct-1", "song-1", "u1")).resolves.toBeNull();
		h.data.songForChordsKey.mockResolvedValue(SONG);
		await expect(chordsKeyFor("acct-2", "song-1", "u1")).resolves.toBeNull();
		h.data.songForChordsKey.mockResolvedValue({ ...SONG, noAi: true });
		await expect(chordsKeyFor("acct-1", "song-1", "u1")).resolves.toBeNull();
	});
});
