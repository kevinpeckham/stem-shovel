import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { barGrid, secondsAtBar, type BarGrid } from "#lib/audio/measures.js";
import type { SectionsAnswer } from "#lib/server/aiDetect.js";
import type { AlignedChart } from "#lib/utils/placedSections.js";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import type { SongSection } from "#lib/val/SongSectionSchema.js";

/** The settings' Sections tab: the remote calls are stand-ins, notifications are recorded. */
const saveSections = vi.hoisted(() =>
	vi.fn<(args: { id: string; sections: SongSection[] }) => Promise<void>>(async () => {}),
);
const detectSections = vi.hoisted(() =>
	vi.fn<(args: { id: string }) => Promise<SectionsAnswer>>(async () => ({
		sections: [],
		notes: "",
	})),
);
vi.mock("#lib/remote/songs.remote.js", () => ({ saveSections, detectSections }));
const notify = vi.hoisted(() => vi.fn());
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify }));

const { SongChanges } = await import("./songChanges.svelte");
const { SongSections } = await import("./songSections.svelte");

function make(sections: SongSection[], { hasScore = false, grid = null as BarGrid | null } = {}) {
	const song = { id: "song1", sections, changes: [] as SongChange[] };
	const onsaved = vi.fn(async () => {});
	const alignChart = vi.fn(async (): Promise<AlignedChart> => ({ reason: "none" }));
	const changes = new SongChanges({
		song: () => song,
		posCtx: () => ({ fps: 25, grid }),
		onsaved: async () => {},
	});
	const ss = new SongSections({
		song: () => song,
		grid: () => grid,
		hasScore: () => hasScore,
		changes,
		alignChart,
		onsaved,
	});
	return { ss, song, onsaved, alignChart };
}

beforeEach(() => {
	saveSections.mockClear();
	detectSections.mockClear();
	notify.mockClear();
	vi.unstubAllGlobals();
});

describe("SongSections", () => {
	test("reset fills the rows from the song; Add row adds a named one, marked as new; Remove drops one", () => {
		const { ss } = make([{ name: "Intro", start: 0 }]);
		ss.reset();
		expect(ss.rows).toEqual([
			{ name: "Intro", time: "00:00:00.00", shown: "00:00:00.00", seconds: 0 },
		]);
		ss.add();
		expect(ss.rows[1]).toEqual({
			name: "Section 2",
			time: "00:00:00.00",
			shown: "",
			seconds: null,
			fresh: true,
		});
		ss.remove(0);
		expect(ss.rows.map((r) => r.name)).toEqual(["Section 2"]);
	});
	test("a new row can be saved as it comes: the first is a real Intro, not a hint that looks like one (a request, 2026-09-28)", async () => {
		const { ss } = make([]);
		ss.reset();
		ss.add();
		expect(ss.rows[0]!.name).toBe("Intro");
		await ss.save();
		expect(ss.error).toBeNull();
		expect(saveSections).toHaveBeenCalledWith({
			id: "song1",
			sections: [{ name: "Intro", start: 0 }],
		});
	});
	test("a row added at the playhead starts there, to the exact second, and is saved so (a request, 2026-09-28)", async () => {
		const { ss } = make([{ name: "Intro", start: 0 }]);
		ss.reset();
		ss.addAt(73.4567);
		expect(ss.rows[1]).toMatchObject({ name: "Section 2", seconds: 73.4567, fresh: true });
		// Shown in the editor's format, and untouched text keeps the exact seconds under it.
		expect(ss.rows[1]!.time).toMatch(/^01:13:11\./);
		expect(ss.rows[1]!.shown).toBe(ss.rows[1]!.time);
		await ss.save();
		expect(saveSections).toHaveBeenCalledWith({
			id: "song1",
			sections: [
				{ name: "Intro", start: 0 },
				{ name: "Section 2", start: 73.4567 },
			],
		});
	});
	test("only the row just added is marked as new", () => {
		const { ss } = make([]);
		ss.add();
		ss.add();
		expect(ss.rows.map((r) => [r.name, r.fresh ?? false])).toEqual([
			["Intro", false],
			["Section 2", true],
		]);
	});

	test("a row saved with the old index loads and saves without it", async () => {
		const old = { name: "Intro", start: 0 } as SongSection;
		const { ss } = make([old]);
		ss.reset();
		expect(ss.rows[0]).not.toHaveProperty("index");
		await ss.save();
		expect(saveSections).toHaveBeenCalledWith({
			id: "song1",
			sections: [{ name: "Intro", start: 0 }],
		});
	});

	test("save names a row that is not a position and saves nothing", async () => {
		const { ss } = make([]);
		ss.rows = [{ name: "Intro", time: "soon", shown: "", seconds: null }];
		await ss.save();
		expect(ss.error).toBe(
			'"soon" is not a position (time 1:23.4, timecode 01:23:15.72, or bars 12|3).',
		);
		expect(saveSections).not.toHaveBeenCalled();
	});

	test("save keeps an untouched row's exact seconds, refreshes and says so", async () => {
		const { ss, onsaved } = make([{ name: "Intro", start: 1.234 }]);
		ss.reset();
		ss.rows.push({ name: "Verse", time: "0:10.0", shown: "", seconds: null });
		await ss.save();
		expect(saveSections).toHaveBeenCalledWith({
			id: "song1",
			sections: [
				{ name: "Intro", start: 1.234 },
				{ name: "Verse", start: 10 },
			],
		});
		expect(onsaved).toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith("Sections saved");
		expect(ss.saving).toBe(false);
	});

	test("Detect on a song without sections saves the answer at once", async () => {
		detectSections.mockResolvedValueOnce({
			sections: [
				{ at: 0, name: "Intro" },
				{ at: 12.34, name: "Verse" },
			],
			notes: "",
		});
		const { ss } = make([]);
		await ss.detect();
		expect(saveSections).toHaveBeenCalledWith({
			id: "song1",
			sections: [
				{ name: "Intro", start: 0 },
				{ name: "Verse", start: 12.3 },
			],
		});
		expect(notify).toHaveBeenCalledWith("2 sections set from the AI", { timeout: 8000 });
		expect(ss.answer).toBeNull();
		expect(ss.busy).toBe(false);
	});

	test("Detect on a song with sections offers the answer; Use these asks first", async () => {
		detectSections.mockResolvedValueOnce({ sections: [{ at: 5, name: "Chorus" }], notes: "" });
		const { ss } = make([{ name: "Intro", start: 0 }], { hasScore: true });
		await ss.detect();
		expect(ss.answer?.sections).toEqual([{ at: 5, name: "Chorus" }]);
		expect(saveSections).not.toHaveBeenCalled();
		const confirm = vi.fn(() => false);
		vi.stubGlobal("confirm", confirm);
		await ss.useAnswer();
		expect(confirm).toHaveBeenCalledWith("Replace the song's sections with the detected ones?");
		expect(saveSections).not.toHaveBeenCalled();
		expect(ss.words).toEqual({ from: "the AI and the chart", ones: "detected" });
	});

	test("Detect while the mix renders says so; an empty answer is a notice", async () => {
		detectSections.mockRejectedValueOnce(Object.assign(new Error("busy"), { status: 409 }));
		const { ss } = make([]);
		await ss.detect();
		expect(ss.error).toBe("The mix is still rendering; try again in a moment");
		await ss.detect();
		expect(ss.error).toBeNull();
		expect(notify).toHaveBeenCalledWith("The AI could not tell the sections apart", {
			kind: "info",
		});
	});

	test("Place from chart says why when the chart cannot be aligned", async () => {
		const { ss, alignChart } = make([], { hasScore: true });
		await ss.placeFromChart();
		expect(alignChart).toHaveBeenCalled();
		expect(ss.source).toBe("chart");
		expect(ss.words).toEqual({ from: "the chart", ones: "placed" });
		expect(notify).toHaveBeenCalledWith("Write the song's chart or attach its score first.", {
			kind: "info",
		});
		expect(saveSections).not.toHaveBeenCalled();
		expect(ss.busy).toBe(false);
	});
});

describe("SongSections on a song with bars", () => {
	// 180 bpm 4/4 from 1.6665: a bar is 1.3333 s.
	const grid = barGrid(
		[
			{ kind: "tempo", start: 0, value: "180" },
			{ kind: "meter", start: 0, value: "4/4" },
		],
		1.6665,
	)!;
	const bar = (n: number) => secondsAtBar(grid, n);
	/** The song as it was left when its start of bar 1 moved 39 ms earlier: two starts a fraction of a beat late. */
	const slipped = () => [
		{ name: "Intro", start: 0 },
		{ name: "Verse", start: bar(5) },
		{ name: "Bridge", start: bar(9) + 0.0392 },
		{ name: "Solo", start: bar(17) + 0.0392 },
	];

	test("counts the starts that slipped off their bar lines", () => {
		const { ss } = make(slipped(), { grid });
		ss.reset();
		expect(ss.rows.slice(1).map((r) => r.time)).toEqual([
			"5 | 1",
			"9 | 1 | 0.118",
			"17 | 1 | 0.118",
		]);
		expect(ss.offBar).toBe(2);
	});

	test("Snap to bars moves them onto the lines and says they are not saved yet; Save stores the lines", async () => {
		const { ss } = make(slipped(), { grid });
		ss.reset();
		ss.snapToBars();
		expect(ss.rows.slice(1).map((r) => r.time)).toEqual(["5 | 1", "9 | 1", "17 | 1"]);
		expect(ss.offBar).toBe(0);
		expect(saveSections).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith(
			"2 starts moved onto their bar lines. Save sections to keep them.",
			{ kind: "info" },
		);
		await ss.save();
		const saved = saveSections.mock.calls[0]![0].sections;
		expect(saved.map((s) => s.name)).toEqual(["Intro", "Verse", "Bridge", "Solo"]);
		expect(saved[0]!.start).toBe(0);
		expect(saved[2]!.start).toBeCloseTo(bar(9), 6);
		expect(saved[3]!.start).toBeCloseTo(bar(17), 6);
	});

	test("one start is said in the singular; a start typed off its line counts before it is saved", () => {
		const { ss } = make(slipped().slice(0, 2), { grid });
		ss.reset();
		expect(ss.offBar).toBe(0);
		ss.rows[1]!.time = "5 | 1 | 0.1";
		expect(ss.offBar).toBe(1);
		ss.snapToBars();
		expect(ss.rows[1]!.time).toBe("5 | 1");
		expect(notify).toHaveBeenCalledWith(
			"1 start moved onto its bar line. Save sections to keep it.",
			{ kind: "info" },
		);
	});

	test("without bars there is nothing to snap", () => {
		const { ss } = make(slipped());
		ss.reset();
		expect(ss.offBar).toBe(0);
		ss.snapToBars();
		expect(notify).not.toHaveBeenCalled();
	});

	test("a detected section lands on its bar line and stays there: no rounding to a tenth of a second", async () => {
		detectSections.mockResolvedValueOnce({
			sections: [{ at: bar(9) + 0.21, name: "Bridge" }],
			notes: "",
		});
		const { ss } = make([], { grid });
		await ss.detect();
		const saved = saveSections.mock.calls[0]![0].sections;
		expect(saved[0]!.start).toBeCloseTo(bar(9), 6);
	});
});
