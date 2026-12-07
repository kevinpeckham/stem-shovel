import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import "../../../tests/helpers/fakeServerModules";
import { data, jobs, resetRemoteMocks } from "../../../tests/helpers/fakeServerModules";

// A chart drawn with columns per row says so, so a test sees the song's choice reach the renderer.
type Drawn = { columns?: string; barNumbers?: string };
const perRow = (o?: Drawn) =>
	(o?.columns === "row" ? " [row]" : "") + (o?.barNumbers === "played" ? " [played]" : "");
vi.mock("#lib/server/chartHtml.js", () => ({
	renderScoreChartHtml: (md: string, o?: Drawn) => `score:${md}${perRow(o)}`,
	renderChartHtml: (md: string, o?: Drawn) => `grid:${md}${perRow(o)}`,
}));
const { songView } = await import("./songView");

const row = (extra: Record<string, unknown> = {}) =>
	({
		id: "s1",
		stems: [],
		files: [],
		demos: [],
		mixes: [],
		chartMarkdown: "| C |",
		lyricsMarkdown: "",
		notesMarkdown: "",
		...extra,
	}) as unknown as Parameters<typeof songView>[0];

beforeEach(() => {
	resetRemoteMocks();
	data.presentSongFiles.mockImplementation(async (s: unknown) => s);
	for (const fn of ["listComments", "listMixComments", "listDemoComments"])
		data[fn].mockResolvedValue([]);
	data.manifestFor.mockResolvedValue({});
	for (const fn of [
		"stemsWantingPlayback",
		"stemsWantingMetadata",
		"stemsWantingWave",
		"demosWantingPlayback",
		"demosWantingPeaks",
		"mixesWantingPlayback",
	])
		data[fn].mockReturnValue([]);
});

describe("songView: the stems' detail peaks", () => {
	it("asks the jobs function for those of the stems whose rendition has none", async () => {
		const stems = [{ id: "st1" }, { id: "st2" }];
		data.stemsWantingWave.mockReturnValue(["st2"]);
		await songView(row({ stems }));
		expect(data.stemsWantingWave).toHaveBeenCalledWith(stems);
		expect(jobs.scheduleStemWave).toHaveBeenCalledWith(["st2"]);
	});
});

describe("songView: a stem's notes are the band's", () => {
	const withNotes = () =>
		row({
			stems: [
				{ id: "st1", label: "Bass", instrument: "Bass guitar", player: "Kevin", notes: "SansAmp." },
			],
		});
	it("left out unless the caller says the viewer is a member; the instrument and the player go to every viewer", async () => {
		const open = (await songView(withNotes())).song.stems[0];
		expect(open).toMatchObject({ instrument: "Bass guitar", player: "Kevin", notes: "" });
		const member = (await songView(withNotes(), { stemNotes: true })).song.stems[0];
		expect(member.notes).toBe("SansAmp.");
	});
});

describe("songView", () => {
	it("serves the settings getSong put in force: an alternate's own, off the timing map", async () => {
		const own = [{ kind: "tempo", start: 0, value: "90" }];
		const view = await songView(
			row({
				changes: own,
				startAt: 3,
				endAt: null,
				useChartTiming: false,
				settingsOwn: true,
				songSpan: { startAt: 1.5, endAt: 200 },
				arrangementId: "arr1",
			}),
		);
		expect(view.song).toMatchObject({
			changes: own,
			startAt: 3,
			endAt: null,
			useChartTiming: false,
			settingsOwn: true,
			songSpan: { startAt: 1.5, endAt: 200 },
			arrangementId: "arr1",
		});
	});

	it("carries the chart's source, null when the chart is the band's own", async () => {
		const source = { kind: "stems", at: "2026-11-10T12:00:00.000Z" };
		expect((await songView(row({ chartSource: source }))).song.chartSource).toEqual(source);
		expect((await songView(row())).song.chartSource).toBeNull();
	});

	it("draws the chart with the song's columns, shared when it has none", async () => {
		const view = await songView(row({ chartColumns: "row" }));
		expect(view.docs.chart).toBe("score:| C | [row]");
		expect(view.song.chartColumns).toBe("row");
		const plain = await songView(row({ chartColumns: null }));
		expect(plain.docs.chart).toBe("score:| C |");
		expect(plain.song.chartColumns).toBe("shared");
	});

	it("draws the chart's bar numbers as played when asked (the song page), written otherwise (the home page's demo)", async () => {
		expect((await songView(row(), { barNumbers: "played" })).docs.chart).toBe(
			"score:| C | [played]",
		);
		expect((await songView(row())).docs.chart).toBe("score:| C |");
		const fromFile = row({
			chartSource: { kind: "file", id: "f1", at: "2026-11-10T12:00:00.000Z" },
			files: [{ id: "f1", kind: "pdf", url: "u", title: "", filename: "a.pdf", status: "ready" }],
		});
		expect((await songView(fromFile, { barNumbers: "played" })).docs.chart).toMatch(
			/^grid:.* \[played\]$/,
		);
	});

	it("a chart read from a PDF keeps the song's columns on its plain grid", async () => {
		const pdf = { id: "f1", kind: "pdf", url: "u", title: "", filename: "a.pdf", status: "ready" };
		const view = await songView(
			row({
				chartSource: { kind: "file", id: "f1", at: "2026-11-10T12:00:00.000Z" },
				files: [pdf],
				chartColumns: "row",
			}),
		);
		expect(view.docs.chart).toBe("grid:| C | [row]");
	});

	describe("the chart's score", () => {
		const at = "2026-11-10T12:00:00.000Z";
		const pdf = {
			id: "f1",
			kind: "pdf",
			url: "https://blob/f1.pdf",
			title: "",
			filename: "Lead sheet.pdf",
			status: "ready",
		};
		it("a chart read from a PDF still attached: the plain grid, the file as its score, no note", async () => {
			const view = await songView(
				row({ chartSource: { kind: "file", id: "f1", at }, files: [pdf], chartMarkdown: "| Hb |" }),
			);
			expect(view.docs.chart).toBe("grid:| Hb |");
			expect(view.song.chartScoreFile).toEqual({
				id: "f1",
				kind: "pdf",
				url: "https://blob/f1.pdf",
				name: "Lead sheet.pdf",
			});
		});
		it("an image counts; its title names it", async () => {
			const image = { ...pdf, kind: "image", title: "Page 1" };
			const view = await songView(
				row({ chartSource: { kind: "file", id: "f1", at }, files: [image] }),
			);
			expect(view.song.chartScoreFile).toMatchObject({ kind: "image", name: "Page 1" });
		});
		it("the file gone, not ready, or another kind of source: the package's score switch", async () => {
			for (const extra of [
				{ chartSource: { kind: "file", id: "f1", at }, files: [] },
				{ chartSource: { kind: "file", id: "f1", at }, files: [{ ...pdf, status: "uploading" }] },
				{ chartSource: { kind: "notation", id: "f1", at }, files: [pdf] },
				{ chartSource: { kind: "stems", at }, files: [pdf] },
				{},
			]) {
				const view = await songView(row(extra));
				expect(view.docs.chart).toBe("score:| C |");
				expect(view.song.chartScoreFile).toBeNull();
			}
		});
	});
});
