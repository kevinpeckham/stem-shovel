import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
	chartHash,
	chartFromDetections,
	type ConfidenceRecord,
	type TimingMap,
} from "@barmark/sync";
import "../../../tests/helpers/fakeServerModules";
import {
	ACCOUNT,
	USER,
	asAdminOf,
	asEditorOf,
	asOutsider,
	asSignedOut,
	asViewerOf,
	call,
	fakeId,
	httpError,
	redirected,
} from "../../../tests/helpers/fakeRequestEvent";
import {
	aiDetect,
	data,
	email,
	givenRow,
	jobs,
	rateLimited,
	resetRemoteMocks,
} from "../../../tests/helpers/fakeServerModules";

/**
 * Authorization of the song remote functions: every mutation finds the
 * entity's account (song, stem, demo, credit or project) and needs an
 * editor there (memberOf → requireEditor), never trusting an account from
 * the request; the private note goes by who may view the song.
 */
import { DraftStoppedError, draftStopNotice } from "#lib/utils/draftStopped.js";
import { DEMO_NOTES_MAX } from "#lib/constants/demoFormats.js";
import { DEMO_NOTES_TOO_LONG } from "#lib/val/DemoNotesSchema.js";

const songs = await import("./songs.remote");

const SONG = fakeId("song-one");
const PROJECT = fakeId("proj-one");
const STEM = fakeId("stem-one");
const DEMO = fakeId("demo-one");
const CREDIT = fakeId("credit-one");
const SLUGS = { account: "band", project: "album", song: "track" };
/** A timing map for the one-bar chart "| C |". */
const TIMING_ONE_BAR = {
	format: "barmark-timing",
	version: 1,
	chart: { bars: 1, hash: chartHash("| C |\n") },
	source: "aligned",
	bars: [{ bar: 1, start: 0 }],
	end: 2,
};

/** The rows access.ts finds, each pointing back to ACCOUNT and the song's project. */
function givenRows() {
	givenRow("song", { accountId: ACCOUNT, projectId: PROJECT });
	givenRow("project", { accountId: ACCOUNT });
	givenRow("stem", { accountId: ACCOUNT, song: { projectId: PROJECT } });
	givenRow("demo", { accountId: ACCOUNT, song: { projectId: PROJECT } });
	givenRow("songCredit", { song: { accountId: ACCOUNT, projectId: PROJECT } });
	data.songSlugs.mockResolvedValue(SLUGS);
	data.projectSlugs.mockResolvedValue(SLUGS);
}

interface Case {
	name: string;
	fn: object;
	input: unknown;
	/** 404 from memberOf; 401 where requireUser comes first. */
	anon?: number;
	arrange?: () => unknown;
	/** The data function that must be reached, with the account first. */
	dataFn: string;
	args: unknown[];
	/** The answer, or the redirect thrown on success. */
	outcome: unknown;
}

beforeEach(() => {
	resetRemoteMocks();
	givenRows();
});

describe("editor-gated functions", () => {
	const cases: Case[] = [
		{
			name: "updateSong",
			fn: songs.updateSong,
			input: { id: SONG, title: "Track", slug: "track" },
			arrange: () => data.updateSong.mockResolvedValue({ ok: true }),
			dataFn: "updateSong",
			args: [ACCOUNT, SONG, expect.objectContaining({ title: "Track", slug: "track" })],
			outcome: redirected("/band/projects/album/track"),
		},
		{
			name: "saveDoc (a shared document)",
			fn: songs.saveDoc,
			input: { songId: SONG, kind: "chart", markdown: "# C" },
			arrange: () => data.saveSongDoc.mockResolvedValue({ ok: true, version: 2, changed: true }),
			dataFn: "saveSongDoc",
			args: [ACCOUNT, USER, SONG, "chart", "# C", { confirmEmpty: false }],
			// The saved chart comes back as the song's own chart: the grid with its score switch.
			// Played bar numbers, as the song page's own load draws its chart (songView).
			outcome: {
				version: 2,
				changed: true,
				html: expect.stringMatching(/^<barmark-score [^>]*bar-numbers="played"/),
			},
		},
		{
			name: "createSong",
			fn: songs.createSong,
			input: { projectId: PROJECT, title: "New" },
			arrange: () => data.createSong.mockResolvedValue({ id: SONG, slug: "new" }),
			dataFn: "createSong",
			args: [ACCOUNT, USER, PROJECT, "New"],
			outcome: redirected("/band/projects/album/new"),
		},
		{
			name: "deleteSong",
			fn: songs.deleteSong,
			input: { id: SONG },
			dataFn: "deleteSong",
			args: [ACCOUNT, SONG],
			outcome: redirected("/band/projects/album"),
		},
		{
			name: "removeStems",
			fn: songs.removeStems,
			input: { ids: [STEM] },
			arrange: () => data.deleteStem.mockResolvedValue({ songId: SONG }),
			dataFn: "deleteStem",
			args: [ACCOUNT, STEM],
			outcome: { removed: 1 },
		},
		{
			name: "deleteStem",
			fn: songs.deleteStem,
			input: { id: STEM },
			arrange: () => data.deleteStem.mockResolvedValue({ songId: SONG }),
			dataFn: "deleteStem",
			args: [ACCOUNT, STEM],
			outcome: { deleted: true },
		},
		{
			name: "deleteDemo",
			fn: songs.deleteDemo,
			input: { id: DEMO },
			arrange: () => data.deleteDemo.mockResolvedValue(true),
			dataFn: "deleteDemo",
			args: [ACCOUNT, DEMO],
			outcome: { deleted: true },
		},
		{
			name: "removeDemoById",
			fn: songs.removeDemoById,
			input: { id: DEMO },
			arrange: () => data.deleteDemo.mockResolvedValue(true),
			dataFn: "deleteDemo",
			args: [ACCOUNT, DEMO],
			outcome: { deleted: true },
		},
		{
			name: "setDemoNotes",
			fn: songs.setDemoNotes,
			input: { id: DEMO, notes: "  Rough take\nlisten for the bass  " },
			arrange: () => data.setDemoNotes.mockResolvedValue(true),
			dataFn: "setDemoNotes",
			args: [ACCOUNT, DEMO, "Rough take\nlisten for the bass"],
			outcome: { saved: true },
		},
		{
			name: "setSongVersion",
			fn: songs.setSongVersion,
			input: { id: SONG, version: "1.2.3" },
			arrange: () => data.setSongVersion.mockResolvedValue({ version: "1.2.3" }),
			dataFn: "setSongVersion",
			args: [ACCOUNT, SONG, "1.2.3"],
			outcome: "1.2.3",
		},
		{
			name: "saveSections",
			fn: songs.saveSections,
			input: { id: SONG, sections: [{ name: "Verse", start: 0 }] },
			arrange: () =>
				data.updateSongSections.mockResolvedValue({
					ok: true,
					sections: [{ name: "Verse", start: 0 }],
				}),
			dataFn: "updateSongSections",
			args: [ACCOUNT, SONG, [{ name: "Verse", start: 0 }]],
			outcome: [{ name: "Verse", start: 0 }],
		},
		{
			name: "saveChanges",
			fn: songs.saveChanges,
			input: { id: SONG, changes: [] },
			arrange: () => data.updateSongChanges.mockResolvedValue({ ok: true, changes: [] }),
			dataFn: "updateSongChanges",
			args: [ACCOUNT, SONG, [], {}, null],
			outcome: [],
		},
		{
			name: "saveChanges on an alternate",
			fn: songs.saveChanges,
			input: { id: SONG, changes: [], arrangementId: fakeId("arr-one") },
			arrange: () => data.updateSongChanges.mockResolvedValue({ ok: true, changes: [] }),
			dataFn: "updateSongChanges",
			args: [ACCOUNT, SONG, [], {}, fakeId("arr-one")],
			outcome: [],
		},
		{
			name: "fillChanges",
			fn: songs.fillChanges,
			input: { id: SONG, changes: [{ kind: "key", start: 0, value: "G" }] },
			arrange: () =>
				data.fillSongChanges.mockResolvedValue({ ok: true, filled: true, changes: [] }),
			dataFn: "fillSongChanges",
			args: [ACCOUNT, SONG, [{ kind: "key", start: 0, value: "G" }], null],
			outcome: { filled: true },
		},
		{
			name: "removeStemMidi",
			fn: songs.removeStemMidi,
			input: { id: STEM },
			arrange: () => data.removeStemMidi.mockResolvedValue(true),
			dataFn: "removeStemMidi",
			args: [ACCOUNT, STEM],
			outcome: { removed: true },
		},
		{
			name: "shareSong",
			fn: songs.shareSong,
			input: { songId: SONG, to: "friend@example.com" },
			anon: 401,
			arrange: () =>
				data.songForMix.mockResolvedValue({
					title: "Track",
					isPrivate: false,
					project: { isPrivate: false, name: "Album" },
				}),
			dataFn: "songSlugs",
			args: [ACCOUNT, SONG],
			outcome: { sent: "friend@example.com" },
		},
		{
			name: "setStemTint",
			fn: songs.setStemTint,
			input: { id: STEM, tint: "sage" },
			arrange: () => data.setStemTint.mockResolvedValue({ id: STEM, tint: "sage" }),
			dataFn: "setStemTint",
			args: [ACCOUNT, STEM, "sage"],
			outcome: { id: STEM, tint: "sage" },
		},
		{
			name: "setStemTint, any color: stored in lower case",
			fn: songs.setStemTint,
			input: { id: STEM, tint: "#C0FFEE" },
			arrange: () => data.setStemTint.mockResolvedValue({ id: STEM, tint: "#c0ffee" }),
			dataFn: "setStemTint",
			args: [ACCOUNT, STEM, "#c0ffee"],
			outcome: { id: STEM, tint: "#c0ffee" },
		},
		{
			name: "setStemDetail",
			fn: songs.setStemDetail,
			input: { id: STEM, field: "instrument", value: " Bass guitar " },
			arrange: () => data.setStemDetail.mockResolvedValue(true),
			dataFn: "setStemDetail",
			args: [ACCOUNT, STEM, "instrument", "Bass guitar"],
			outcome: { saved: true },
		},
		{
			name: "setStemNotes",
			fn: songs.setStemNotes,
			input: { id: STEM, notes: "SansAmp, flatwounds." },
			arrange: () => data.setStemNotes.mockResolvedValue(true),
			dataFn: "setStemNotes",
			args: [ACCOUNT, STEM, "SansAmp, flatwounds."],
			outcome: { saved: true },
		},
		{
			name: "renameStem",
			fn: songs.renameStem,
			input: { id: STEM, label: "Bass" },
			arrange: () => data.renameStem.mockResolvedValue({ id: STEM, label: "Bass" }),
			dataFn: "renameStem",
			args: [ACCOUNT, STEM, "Bass"],
			outcome: { id: STEM, label: "Bass" },
		},
		{
			name: "reorderStems",
			fn: songs.reorderStems,
			input: { songId: SONG, ids: [STEM] },
			arrange: () => data.reorderStems.mockResolvedValue([STEM]),
			dataFn: "reorderStems",
			args: [ACCOUNT, SONG, [STEM], null],
			outcome: { ids: [STEM] },
		},
		{
			name: "askAiAboutSong",
			fn: songs.askAiAboutSong,
			input: { id: SONG },
			anon: 401,
			arrange: () => {
				data.songForMix.mockResolvedValue({
					accountId: ACCOUNT,
					noAi: false,
					project: { noAi: false },
					mixUrl: "https://blob/mix.mp3",
					changes: [],
				});
				data.scoreForAi.mockResolvedValue({
					kind: "musicxml",
					format: "mxl",
					url: "https://blob/score.mxl",
					filename: "score.mxl",
					title: "",
				});
				aiDetect.askAiAboutMix.mockResolvedValue({ tempo: 120 });
			},
			dataFn: "songForMix",
			args: [SONG],
			outcome: { tempo: 120 },
		},
		{
			name: "draftChart",
			fn: songs.draftChart,
			input: {
				id: SONG,
				chords: [{ bar: 1, bars: 1, chord: "C" }],
				bars: [{ bar: 1, notes: "C4" }],
				grid: [0, 2],
			},
			anon: 401,
			arrange: () => {
				data.getSongById.mockResolvedValue({
					title: "Track",
					noAi: false,
					project: { noAi: false },
					changes: [],
					startAt: 0,
					sections: [],
				});
				data.chartExamples.mockResolvedValue([]);
				aiDetect.draftChartWithAi.mockResolvedValue({
					chords: "C",
					sections: [],
					progressions: [],
					chart: "| C |",
					notes: "",
				});
			},
			dataFn: "getSongById",
			args: [ACCOUNT, SONG],
			outcome: {
				chords: "C",
				sections: [],
				progressions: [],
				chart: "| C |",
				notes: "",
				chartHtml: expect.stringMatching(/^<barmark-chart /),
				timing: expect.objectContaining({ format: "barmark-timing" }),
				confidence: expect.objectContaining({ format: "barmark-confidence" }),
				diagnostics: expect.any(Array),
				source: "ai",
				barStarts: [0, 2],
				onTracker: false,
				gridNote: null,
			},
		},
		{
			name: "reconcileChords",
			fn: songs.reconcileChords,
			input: {
				id: SONG,
				chords: [{ bar: 1, bars: 1, chord: "C" }],
				bars: [{ bar: 1, notes: "C4" }],
			},
			anon: 401,
			arrange: () => {
				data.getSongById.mockResolvedValue({
					noAi: false,
					project: { noAi: false },
					changes: [],
				});
				aiDetect.reconcileChordsWithAi.mockResolvedValue({ chords: ["Am"], error: null });
			},
			dataFn: "getSongById",
			args: [ACCOUNT, SONG],
			outcome: { chords: ["Am"], error: null },
		},
		{
			name: "saveChartDraft",
			fn: songs.saveChartDraft,
			input: { id: SONG, markdown: "| C |\n" },
			anon: 401,
			arrange: () => {
				data.getSongById.mockResolvedValue({ chartMarkdown: "" });
				data.saveSongDoc.mockResolvedValue({ ok: true, version: 1 });
			},
			dataFn: "saveSongDoc",
			args: [ACCOUNT, USER, SONG, "chart", "| C |\n", { source: undefined }],
			outcome: { version: 1 },
		},
		{
			name: "saveChartTiming",
			fn: songs.saveChartTiming,
			input: { id: SONG, timing: TIMING_ONE_BAR },
			anon: 401,
			arrange: () => data.getSongById.mockResolvedValue({ chartMarkdown: "| C |\n" }),
			dataFn: "setChartTiming",
			args: [ACCOUNT, SONG, TIMING_ONE_BAR, null],
			outcome: { saved: true },
		},
		{
			name: "setChartTimingUse",
			fn: songs.setChartTimingUse,
			input: { id: SONG, use: true },
			arrange: () => data.setUseChartTiming.mockResolvedValue(true),
			dataFn: "setUseChartTiming",
			args: [ACCOUNT, SONG, true],
			outcome: { use: true },
		},
		{
			name: "setChartColumns",
			fn: songs.setChartColumns,
			input: { id: SONG, columns: "row" },
			arrange: () => data.setSongChartColumns.mockResolvedValue(true),
			dataFn: "setSongChartColumns",
			args: [ACCOUNT, SONG, "row"],
			outcome: { columns: "row" },
		},
		{
			name: "useChartlessGrid",
			fn: songs.useChartlessGrid,
			input: { id: SONG, startAt: 0.5, bpm: 132 },
			arrange: () => data.setSongStartAndTempo.mockResolvedValue(true),
			dataFn: "setSongStartAndTempo",
			args: [ACCOUNT, SONG, 0.5, 132, null],
			outcome: { startAt: 0.5, bpm: 132 },
		},
		{
			name: "useChartlessGrid on an alternate",
			fn: songs.useChartlessGrid,
			input: { id: SONG, startAt: 0.5, bpm: 132, arrangementId: fakeId("arr-one") },
			arrange: () => data.setSongStartAndTempo.mockResolvedValue(true),
			dataFn: "setSongStartAndTempo",
			args: [ACCOUNT, SONG, 0.5, 132, fakeId("arr-one")],
			outcome: { startAt: 0.5, bpm: 132 },
		},
		{
			name: "clearChartTiming",
			fn: songs.clearChartTiming,
			input: { id: SONG },
			dataFn: "setChartTiming",
			args: [ACCOUNT, SONG, null, null],
			outcome: { cleared: true },
		},
		{
			name: "songNotes",
			fn: songs.songNotes,
			input: { id: SONG },
			arrange: () => data.songNotesFor.mockResolvedValue({ notes: [], done: true }),
			dataFn: "songNotesFor",
			args: [ACCOUNT, SONG],
			outcome: { notes: [], done: true },
		},
		{
			name: "setSongStage",
			fn: songs.setSongStage,
			input: { id: SONG, stage: "mixing" },
			arrange: () => data.setSongStage.mockResolvedValue(true),
			dataFn: "setSongStage",
			args: [ACCOUNT, SONG, "mixing"],
			outcome: { stage: "mixing" },
		},
		{
			name: "saveDefaultMix",
			fn: songs.saveDefaultMix,
			input: { id: SONG, gains: [{ id: STEM, gain: 0.5 }] },
			arrange: () => data.setDefaultMix.mockResolvedValue(true),
			dataFn: "setDefaultMix",
			args: [ACCOUNT, SONG, [{ id: STEM, gain: 0.5, pan: 0 }], null],
			outcome: { saved: 1 },
		},
		{
			name: "addSongCredit",
			fn: songs.addSongCredit,
			input: { songId: SONG, role: "composer", name: "Ann" },
			arrange: () => data.addSongCredit.mockResolvedValue({ id: fakeId("artist"), name: "Ann" }),
			dataFn: "addSongCredit",
			args: [ACCOUNT, SONG, "composer", "Ann"],
			outcome: { artistId: fakeId("artist"), name: "Ann" },
		},
		{
			name: "removeSongCredit",
			fn: songs.removeSongCredit,
			input: { id: CREDIT },
			arrange: () => data.removeSongCredit.mockResolvedValue(true),
			dataFn: "removeSongCredit",
			args: [ACCOUNT, CREDIT],
			outcome: { removed: true },
		},
	];
	for (const c of cases) {
		const run = () => {
			c.arrange?.();
			return call(c.fn, c.input);
		};
		const expectSuccess = async () => {
			if (typeof c.outcome === "object" && c.outcome && "status" in c.outcome)
				await expect(run()).rejects.toMatchObject(c.outcome);
			else await expect(run()).resolves.toEqual(c.outcome);
		};
		describe(c.name, () => {
			it(`${c.anon ?? 401} signed out`, async () => {
				asSignedOut();
				await expect(run()).rejects.toMatchObject(httpError(c.anon ?? 401));
				expect(data[c.dataFn]).not.toHaveBeenCalled();
			});
			it("404 for a member of another account", async () => {
				asOutsider();
				await expect(run()).rejects.toMatchObject(httpError(404));
				expect(data[c.dataFn]).not.toHaveBeenCalled();
			});
			it("404 for a viewer of the account", async () => {
				asViewerOf(ACCOUNT);
				await expect(run()).rejects.toMatchObject(httpError(404));
				expect(data[c.dataFn]).not.toHaveBeenCalled();
			});
			it("404 for a member not added to the restricted project", async () => {
				asEditorOf(ACCOUNT);
				data.projectRestricted.mockResolvedValue(true);
				await expect(run()).rejects.toMatchObject(httpError(404));
				expect(data[c.dataFn]).not.toHaveBeenCalled();
			});
			it("an admin passes the restriction", async () => {
				asAdminOf(ACCOUNT);
				data.projectRestricted.mockResolvedValue(true);
				await expectSuccess();
				expect(data.projectRestricted).not.toHaveBeenCalled();
			});
			it("a member reaches the data layer scoped by the account", async () => {
				asEditorOf(ACCOUNT);
				await expectSuccess();
				expect(data[c.dataFn]).toHaveBeenCalledWith(...c.args);
			});
		});
	}
});

describe("saveDoc for the private note (whoever may view the song)", () => {
	const input = { songId: SONG, kind: "mynotes", markdown: "mine" };
	beforeEach(() => {
		data.songViewRow.mockResolvedValue({
			id: SONG,
			projectId: PROJECT,
			isPrivate: true,
			accountId: ACCOUNT,
			project: { isPrivate: false, isRestricted: false },
		});
		data.saveUserNote.mockResolvedValue({
			ok: true,
			version: 1,
			changed: true,
			html: "<p>mine</p>",
		});
	});
	it("401 signed out", async () => {
		asSignedOut();
		await expect(call(songs.saveDoc, input)).rejects.toMatchObject(httpError(401));
	});
	it("404 for a stranger to a private song", async () => {
		asOutsider();
		await expect(call(songs.saveDoc, input)).rejects.toMatchObject(httpError(404));
		expect(data.saveUserNote).not.toHaveBeenCalled();
	});
	it("a viewer keeps their own note, filed under the song's account", async () => {
		asViewerOf(ACCOUNT);
		await expect(call(songs.saveDoc, input)).resolves.toEqual({
			version: 1,
			changed: true,
			html: "<p>mine</p>",
		});
		expect(data.saveUserNote).toHaveBeenCalledWith(SONG, USER, ACCOUNT, "mine", undefined, {
			confirmEmpty: false,
		});
		expect(data.saveSongDoc).not.toHaveBeenCalled();
	});
});

describe("saveDoc stores a chart without the editor's escapes", () => {
	beforeEach(() => {
		asEditorOf(ACCOUNT);
		data.saveSongDoc.mockResolvedValue({ ok: true, version: 2, changed: true });
	});
	it("unescapes a chart before it is stored", async () => {
		const markdown = String.raw`\## Verse` + "\n" + String.raw`\| D \| A \*x\* \[2/4\] G\_A \|`;
		await call(songs.saveDoc, { songId: SONG, kind: "chart", markdown });
		expect(data.saveSongDoc).toHaveBeenCalledWith(
			ACCOUNT,
			USER,
			SONG,
			"chart",
			"## Verse\n| D | A *x* [2/4] G_A |",
			{ confirmEmpty: false },
		);
	});
	it("leaves the other documents as written", async () => {
		const markdown = String.raw`a \| b`;
		await call(songs.saveDoc, { songId: SONG, kind: "lyrics", markdown });
		expect(data.saveSongDoc).toHaveBeenCalledWith(ACCOUNT, USER, SONG, "lyrics", markdown, {
			confirmEmpty: false,
		});
	});
});

describe("side effects of the editor-gated functions", () => {
	it("reorderStems and saveDefaultMix act on the named arrangement; an alternate's mix renders nothing yet", async () => {
		asEditorOf(ACCOUNT);
		const ARR = fakeId("arr-one");
		data.reorderStems.mockResolvedValue([STEM]);
		await call(songs.reorderStems, { songId: SONG, ids: [STEM], arrangementId: ARR });
		expect(data.reorderStems).toHaveBeenCalledWith(ACCOUNT, SONG, [STEM], ARR);
		data.setDefaultMix.mockResolvedValue(true);
		const gains = [{ id: STEM, gain: 1, muted: true }];
		await call(songs.saveDefaultMix, { id: SONG, gains, arrangementId: ARR });
		expect(data.setDefaultMix).toHaveBeenCalledWith(ACCOUNT, SONG, [{ ...gains[0], pan: 0 }], ARR);
		expect(jobs.scheduleMix).not.toHaveBeenCalled();
		data.reorderStems.mockResolvedValue(null);
		await expect(
			call(songs.reorderStems, { songId: SONG, ids: [STEM], arrangementId: ARR }),
		).rejects.toMatchObject(httpError(404));
	});
	it("deleteStem and saveDefaultMix re-render the mix in the jobs function", async () => {
		asEditorOf(ACCOUNT);
		data.deleteStem.mockResolvedValue({ songId: SONG });
		data.setDefaultMix.mockResolvedValue(true);
		await call(songs.deleteStem, { id: STEM });
		expect(jobs.scheduleMix).toHaveBeenCalledWith([SONG]);
		await call(songs.saveDefaultMix, { id: SONG, gains: [{ id: STEM, gain: 1 }] });
		expect(jobs.scheduleMix).toHaveBeenLastCalledWith([SONG]);
	});
	it("shareSong on a private song makes a viewing link for the recipient under the account", async () => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			title: "Track",
			isPrivate: true,
			project: { isPrivate: false, name: "Album" },
		});
		data.createShareLink.mockResolvedValue({ code: "sharecode" });
		await call(songs.shareSong, { songId: SONG, to: "friend@example.com" });
		expect(data.createShareLink).toHaveBeenCalledWith(
			ACCOUNT,
			USER,
			{ songId: SONG },
			expect.objectContaining({ maxUses: null }),
		);
		expect(email.sendShareEmail).toHaveBeenCalledWith(
			expect.objectContaining({ to: "friend@example.com", url: "http://localhost/s/sharecode" }),
		);
	});
	describe("shareSong aimed at a demo recording", () => {
		const DEMO = fakeId("demo-one");
		const input = { songId: SONG, demoId: DEMO, to: "friend@example.com" };
		beforeEach(() => {
			data.songForMix.mockResolvedValue({
				title: "Track",
				isPrivate: true,
				project: { isPrivate: false, name: "Album" },
			});
			data.songSlugs.mockResolvedValue({ account: "acct", project: "album", song: "track" });
			data.demoOwnership.mockResolvedValue({ id: DEMO, songId: SONG, label: "Phone memo" });
			data.createShareLink.mockResolvedValue({ code: "sharecode" });
		});
		it("401 signed out; 404 for an outsider, a viewer and a member kept out of the restricted project", async () => {
			asSignedOut();
			await expect(call(songs.shareSong, input)).rejects.toMatchObject(httpError(401));
			asOutsider();
			await expect(call(songs.shareSong, input)).rejects.toMatchObject(httpError(404));
			asViewerOf(ACCOUNT);
			await expect(call(songs.shareSong, input)).rejects.toMatchObject(httpError(404));
			asEditorOf(ACCOUNT);
			data.projectRestricted.mockResolvedValue(true);
			await expect(call(songs.shareSong, input)).rejects.toMatchObject(httpError(404));
			expect(email.sendShareEmail).not.toHaveBeenCalled();
		});
		it("404 for a demo of another song; a mix and a demo together are refused", async () => {
			asEditorOf(ACCOUNT);
			data.demoOwnership.mockResolvedValue({ id: DEMO, songId: fakeId("song-two"), label: "x" });
			await expect(call(songs.shareSong, input)).rejects.toMatchObject(httpError(404));
			await expect(
				call(songs.shareSong, { ...input, mixId: fakeId("mix-one") }),
			).rejects.toBeDefined();
			expect(email.sendShareEmail).not.toHaveBeenCalled();
		});
		it("a private song: the viewing link records the demo, and the email names it", async () => {
			asEditorOf(ACCOUNT);
			await expect(call(songs.shareSong, input)).resolves.toEqual({ sent: "friend@example.com" });
			expect(data.createShareLink).toHaveBeenCalledWith(
				ACCOUNT,
				USER,
				{ songId: SONG, demoId: DEMO },
				expect.objectContaining({ maxUses: null }),
			);
			expect(email.sendShareEmail).toHaveBeenCalledWith(
				expect.objectContaining({
					url: "http://localhost/s/sharecode",
					mix: null,
					demo: expect.objectContaining({ label: "Phone memo" }),
				}),
			);
		});
		it("a public song: the email carries the demo page's own address", async () => {
			asEditorOf(ACCOUNT);
			data.songForMix.mockResolvedValue({
				title: "Track",
				isPrivate: false,
				project: { isPrivate: false, name: "Album" },
			});
			await call(songs.shareSong, input);
			expect(data.createShareLink).not.toHaveBeenCalled();
			expect(email.sendShareEmail).toHaveBeenCalledWith(
				expect.objectContaining({
					url: `http://localhost/acct/projects/album/track/demos/${DEMO}`,
				}),
			);
		});
	});
	it("askAiAboutSong refuses a song whose project opted out of AI", async () => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			noAi: false,
			project: { noAi: true },
			mixUrl: "https://blob/mix.mp3",
			changes: [],
		});
		await expect(call(songs.askAiAboutSong, { id: SONG })).rejects.toMatchObject(httpError(403));
		expect(aiDetect.askAiAboutMix).not.toHaveBeenCalled();
	});
	it("askAiAboutSong refuses a song without a score (412): the model reads the chart, it does not hear", async () => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			noAi: false,
			project: { noAi: false },
			mixUrl: "https://blob/mix.mp3",
			changes: [{ kind: "tempo", start: 0, value: "120" }],
		});
		data.scoreForAi.mockResolvedValue(null);
		await expect(call(songs.askAiAboutSong, { id: SONG })).rejects.toMatchObject(httpError(412));
		expect(aiDetect.askAiAboutMix).not.toHaveBeenCalled();
	});
	it("askAiAboutSong sends the song's score with its tempo and meter, never its key", async () => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			noAi: false,
			project: { noAi: false },
			mixUrl: "https://blob/mix.mp3",
			changes: [
				{ kind: "key", start: 0, value: "C major" },
				{ kind: "meter", start: 0, value: "3/4" },
			],
		});
		const score = {
			kind: "musicxml",
			format: "mxl",
			url: "https://blob/score.mxl",
			filename: "score.mxl",
			title: "",
		};
		data.scoreForAi.mockResolvedValue(score);
		aiDetect.askAiAboutMix.mockResolvedValue({ tempo: 96, key: "C major", keyChanges: [] });
		await expect(call(songs.askAiAboutSong, { id: SONG })).resolves.toMatchObject({ tempo: 96 });
		expect(data.scoreForAi).toHaveBeenCalledWith(ACCOUNT, SONG);
		expect(aiDetect.askAiAboutMix).toHaveBeenCalledWith(
			"https://blob/mix.mp3",
			{ tempo: null, meter: "3/4" },
			{ userId: USER, songId: SONG, accountId: ACCOUNT },
			score,
		);
	});
	it("detectSections sends the mix, the score, the band's section names and the existing sections", async () => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			noAi: false,
			project: { noAi: false },
			mixUrl: "https://blob/mix.mp3",
			changes: [{ kind: "tempo", start: 0, value: "120" }],
		});
		data.scoreForAi.mockResolvedValue(null);
		data.sectionVocabulary.mockResolvedValue(["Verse", "Chorus"]);
		data.getSongById.mockResolvedValue({ sections: [{ index: "I", name: "Intro", start: 0 }] });
		const answer = {
			sections: [
				{ at: 0, name: "Intro" },
				{ at: 30.5, name: "Verse" },
			],
			confidence: 0.9,
			notes: "",
		};
		aiDetect.detectSectionsWithAi.mockResolvedValue(answer);
		await expect(call(songs.detectSections, { id: SONG })).resolves.toEqual(answer);
		expect(aiDetect.detectSectionsWithAi).toHaveBeenCalledWith(
			"https://blob/mix.mp3",
			{
				tempo: "120",
				meter: null,
				existing: [{ name: "Intro", start: 0 }],
				vocabulary: ["Verse", "Chorus"],
			},
			{ userId: USER, songId: SONG, accountId: ACCOUNT },
			null,
		);
	});
	it("detectSections refuses a song whose project opted out of AI, and waits for the mix", async () => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			noAi: false,
			project: { noAi: true },
			mixUrl: "https://blob/mix.mp3",
			changes: [],
		});
		await expect(call(songs.detectSections, { id: SONG })).rejects.toMatchObject(httpError(403));
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			noAi: false,
			project: { noAi: false },
			mixUrl: null,
			changes: [],
		});
		await expect(call(songs.detectSections, { id: SONG })).rejects.toMatchObject(httpError(409));
		expect(aiDetect.detectSectionsWithAi).not.toHaveBeenCalled();
	});
	it("saveChartDraft stores a draft that parses in barmark's canonical form", async () => {
		asEditorOf(ACCOUNT);
		data.getSongById.mockResolvedValue({ chartMarkdown: "" });
		data.saveSongDoc.mockResolvedValue({ ok: true, version: 2 });
		await expect(
			call(songs.saveChartDraft, { id: SONG, markdown: "## Verse\n|  D |A|   Bm | G  |\n" }),
		).resolves.toEqual({ version: 2 });
		expect(data.saveSongDoc).toHaveBeenCalledWith(
			ACCOUNT,
			USER,
			SONG,
			"chart",
			"## Verse\n| D | A | Bm | G |\n",
			{ source: undefined },
		);
	});
	it("saveChartDraft passes the draft's source to the chart's save", async () => {
		asEditorOf(ACCOUNT);
		data.getSongById.mockResolvedValue({ chartMarkdown: "old" });
		data.saveSongDoc.mockResolvedValue({ ok: true, version: 4 });
		const source = {
			kind: "notation" as const,
			id: "n1n1n1n1n1n1n1n1n1n1n",
			name: "Lead sheet",
			at: "2026-11-10T12:00:00.000Z",
		};
		await call(songs.saveChartDraft, { id: SONG, markdown: "| C |\n", replace: true, source });
		expect(data.saveSongDoc).toHaveBeenCalledWith(ACCOUNT, USER, SONG, "chart", "| C |\n", {
			source,
		});
	});
	it("saveChartDraft stores a draft with an error as written", async () => {
		asEditorOf(ACCOUNT);
		data.getSongById.mockResolvedValue({ chartMarkdown: "" });
		data.saveSongDoc.mockResolvedValue({ ok: true, version: 3 });
		const markdown = "## Verse\n|  D | Hzz7 |\n";
		await call(songs.saveChartDraft, { id: SONG, markdown });
		expect(data.saveSongDoc).toHaveBeenCalledWith(ACCOUNT, USER, SONG, "chart", markdown, {
			source: undefined,
		});
	});
	it("saveChartDraft refuses to overwrite a chart unless told to", async () => {
		asEditorOf(ACCOUNT);
		data.getSongById.mockResolvedValue({ chartMarkdown: "old" });
		await expect(call(songs.saveChartDraft, { id: SONG, markdown: "C" })).rejects.toMatchObject(
			httpError(409),
		);
		expect(data.saveSongDoc).not.toHaveBeenCalled();
	});
});

describe("a detection from the stems marks its key as the app's own", () => {
	const heard = [
		{ kind: "key" as const, start: 0, value: "B" },
		{ kind: "tempo" as const, start: 0, value: "110" },
	];
	const byStems = { source: "stems", keys: [{ start: 0, value: "B" }] };
	beforeEach(() => asEditorOf(ACCOUNT));

	it("saveChanges with fromStems records the key rows it saved; a member's own save records nothing", async () => {
		data.updateSongChanges.mockResolvedValue({ ok: true, changes: heard });
		await call(songs.saveChanges, { id: SONG, changes: heard, fromStems: true });
		expect(data.setSongKeySet).toHaveBeenCalledWith(ACCOUNT, SONG, byStems);
		data.setSongKeySet.mockClear();
		await call(songs.saveChanges, { id: SONG, changes: heard });
		expect(data.setSongKeySet).not.toHaveBeenCalled();
	});

	it("an alternate arrangement's settings are never marked: the chords are Main's", async () => {
		data.updateSongChanges.mockResolvedValue({ ok: true, changes: heard });
		await call(songs.saveChanges, {
			id: SONG,
			changes: heard,
			fromStems: true,
			arrangementId: fakeId("arr-one"),
		});
		expect(data.setSongKeySet).not.toHaveBeenCalled();
	});

	it("fillChanges records the key only when it filled the song", async () => {
		data.fillSongChanges.mockResolvedValue({ ok: true, filled: false, changes: [] });
		await call(songs.fillChanges, { id: SONG, changes: heard, fromStems: true });
		expect(data.setSongKeySet).not.toHaveBeenCalled();
		data.fillSongChanges.mockResolvedValue({ ok: true, filled: true, changes: heard });
		await call(songs.fillChanges, { id: SONG, changes: heard, fromStems: true });
		expect(data.setSongKeySet).toHaveBeenCalledWith(ACCOUNT, SONG, byStems);
	});
});

describe("chordsKey", () => {
	const stored = {
		mix: "mix-1",
		rule: { keys: [{ start: 0, value: "E major" }], margin: 0.2 },
		ai: null,
		keys: [{ start: 0, value: "E major" }],
		source: "chords",
		sure: true,
	};
	const row = {
		id: SONG,
		accountId: ACCOUNT,
		noAi: false,
		project: { noAi: false },
		changes: [],
		keySet: null,
		keyChords: stored,
		chordsJson: { version: "v", frameSec: 0.5, frames: 0, runs: [] },
		chordsKey: "mix-1",
		mixKey: "mix-1",
	};
	it("a member gets the chords' key, what read it and whether it is sure", async () => {
		asEditorOf(ACCOUNT);
		data.songForChordsKey.mockResolvedValue(row);
		await expect(call(songs.chordsKey, { id: SONG })).resolves.toEqual({
			keys: [{ start: 0, value: "E major" }],
			source: "chords",
			sure: true,
		});
	});
	it("null without chords for the mix, and past the hourly limit; 404 for an outsider", async () => {
		asEditorOf(ACCOUNT);
		data.songForChordsKey.mockResolvedValue({ ...row, chordsKey: "mix-0" });
		await expect(call(songs.chordsKey, { id: SONG })).resolves.toBeNull();
		data.songForChordsKey.mockResolvedValue(row);
		rateLimited.mockResolvedValue(true);
		await expect(call(songs.chordsKey, { id: SONG })).resolves.toBeNull();
		asOutsider();
		await expect(call(songs.chordsKey, { id: SONG })).rejects.toMatchObject(httpError(404));
	});
});

describe("reconcileChords", () => {
	const input = {
		id: SONG,
		chords: [
			{ bar: 1, bars: 2, chord: "D" },
			{ bar: 3, bars: 1, chord: "G" },
		],
		bars: [
			{ bar: 1, notes: "D2" },
			{ bar: 2, notes: "D2" },
			{ bar: 3, notes: "G2" },
		],
	};
	const song = (over: Record<string, unknown> = {}) => ({
		noAi: false,
		project: { noAi: false },
		changes: [
			{ kind: "key", start: 0, value: "D major" },
			{ kind: "meter", start: 0, value: "4/4" },
			{ kind: "tempo", start: 0, value: "120" },
			{ kind: "key", start: 30, value: "E major" },
		],
		...over,
	});
	beforeEach(() => asEditorOf(ACCOUNT));
	it("sends the key, meter and tempo at 0:00 and the detector's chord per bar", async () => {
		data.getSongById.mockResolvedValue(song());
		aiDetect.reconcileChordsWithAi.mockResolvedValue({ chords: ["D", "Bm", "G"], error: null });
		await expect(call(songs.reconcileChords, input)).resolves.toEqual({
			chords: ["D", "Bm", "G"],
			error: null,
		});
		expect(aiDetect.reconcileChordsWithAi).toHaveBeenCalledWith(
			{
				key: "D major",
				meter: "4/4",
				tempo: "120",
				chords: ["D", "D", "G"],
				bars: input.bars,
			},
			{ userId: USER, songId: SONG },
		);
	});
	it("an answer that did not parse comes back as it is, not as an error", async () => {
		data.getSongById.mockResolvedValue(song());
		aiDetect.reconcileChordsWithAi.mockResolvedValue({
			chords: null,
			error: "expected 3 bars, got 2",
		});
		await expect(call(songs.reconcileChords, input)).resolves.toEqual({
			chords: null,
			error: "expected 3 bars, got 2",
		});
	});
	it("502 when the gateway fails", async () => {
		data.getSongById.mockResolvedValue(song());
		aiDetect.reconcileChordsWithAi.mockRejectedValue(new Error("gateway down"));
		await expect(call(songs.reconcileChords, input)).rejects.toMatchObject(httpError(502));
	});
	it("403 when AI is off for the song; 429 past its own limit", async () => {
		data.getSongById.mockResolvedValue(song({ noAi: true }));
		await expect(call(songs.reconcileChords, input)).rejects.toMatchObject(httpError(403));
		data.getSongById.mockResolvedValue(song());
		rateLimited.mockResolvedValue(true);
		await expect(call(songs.reconcileChords, input)).rejects.toMatchObject(httpError(429));
		expect(rateLimited).toHaveBeenCalledWith(`reconcile:${USER}`, 10, 3_600_000);
		expect(aiDetect.reconcileChordsWithAi).not.toHaveBeenCalled();
	});
	it("503 when the gateway is not configured", async () => {
		aiDetect.aiAvailable.mockReturnValue(false);
		await expect(call(songs.reconcileChords, input)).rejects.toMatchObject(httpError(503));
	});
});

describe("draftChart builds the chart on the browser's grid", () => {
	const GRID = [0, 2, 4, 6, 8];
	const input = {
		id: SONG,
		chords: [
			{ bar: 1, bars: 2, chord: "D" },
			{ bar: 3, bars: 1, chord: "G" },
			{ bar: 4, bars: 1, chord: "A" },
		],
		bars: [{ bar: 1, notes: "D2" }],
		grid: GRID,
	};
	const song = (over: Record<string, unknown> = {}) => ({
		title: "Track",
		noAi: false,
		project: { noAi: false },
		changes: [
			{ kind: "tempo", start: 0, value: "120" },
			{ kind: "meter", start: 0, value: "4/4" },
			{ kind: "key", start: 0, value: "D major" },
		],
		startAt: 0,
		sections: [
			{ name: "Verse", start: 0 },
			{ name: "Chorus", start: 4 },
		],
		...over,
	});
	const answer = (chart: string) => ({
		chords: "D % G A",
		sections: [{ name: "Verse", bar: 1 }],
		progressions: [],
		chart,
		notes: "",
	});
	/** The draft as the card reads it. */
	const drafted = (i: unknown) =>
		call(songs.draftChart, i) as Promise<{
			chart: string;
			source: string;
			timing: TimingMap | null;
			confidence: ConfidenceRecord | null;
			diagnostics: unknown[];
		}>;
	beforeEach(() => {
		asEditorOf(ACCOUNT);
		data.chartExamples.mockResolvedValue([]);
		data.songDetectionsFor.mockResolvedValue({ chordsJson: null, mixKey: "mix-1" });
	});

	it("without the AI the built chart is the draft, with its map, sections by bar and no rate limit", async () => {
		aiDetect.aiAvailable.mockReturnValue(false);
		data.getSongById.mockResolvedValue(song());
		const draft = await drafted(input);
		expect(draft).toMatchObject({
			chords: "",
			sections: [
				{ name: "Verse", bar: 1 },
				{ name: "Chorus", bar: 3 },
			],
			progressions: [],
			notes: "",
			source: "built",
			chartHtml: expect.stringMatching(/^<barmark-chart /),
			timing: {
				chart: { bars: 4 },
				recording: { id: "mix-1", duration: 8 },
				end: 8,
			},
		});
		expect(draft.chart).toContain("key: D, time: 4/4, tempo: 120");
		expect(draft.confidence?.bars).toHaveLength(4);
		expect(aiDetect.draftChartWithAi).not.toHaveBeenCalled();
		expect(rateLimited).not.toHaveBeenCalled();
	});

	it("a draft the model stopped (the gateway's safety filter) is the built chart with the reason, not an error", async () => {
		data.getSongById.mockResolvedValue(song());
		aiDetect.draftChartWithAi.mockRejectedValue(new DraftStoppedError("content-filter"));
		const draft = (await call(songs.draftChart, input)) as { chart: string };
		expect(draft).toMatchObject({
			source: "built",
			stopped: { reason: "content-filter" },
			diagnostics: [{ level: "warning", message: draftStopNotice("content-filter") }],
		});
		expect(draft.chart).toContain("| D |");
	});

	it("any other AI failure is a 502 with its message", async () => {
		data.getSongById.mockResolvedValue(song());
		aiDetect.draftChartWithAi.mockRejectedValue(new Error("The model's answer did not make sense"));
		await expect(call(songs.draftChart, input)).rejects.toMatchObject(httpError(502));
	});

	it("a song with AI switched off gets the built chart too", async () => {
		data.getSongById.mockResolvedValue(song({ project: { noAi: true } }));
		await expect(call(songs.draftChart, input)).resolves.toMatchObject({ source: "built" });
		expect(aiDetect.draftChartWithAi).not.toHaveBeenCalled();
	});

	it("422 when the grid gives no bars", async () => {
		data.getSongById.mockResolvedValue(song());
		await expect(call(songs.draftChart, { ...input, grid: [0, 0] })).rejects.toMatchObject(
			httpError(422),
		);
	});

	it("the AI refines the starting chart; the same bar count keeps the map, re-hashed to the refined chart", async () => {
		data.getSongById.mockResolvedValue(song());
		const refined =
			"key: D, time: 4/4, tempo: 120\n\n## Verse\n| D | % |\n\n## Chorus\n| G | A |\n";
		aiDetect.draftChartWithAi.mockResolvedValue(answer(refined));
		const draft = await drafted(input);
		const sent = aiDetect.draftChartWithAi.mock.calls[0][0];
		expect(sent).toMatchObject({
			title: "Track",
			tempo: "120",
			key: "D major",
			meter: "4/4",
			bars: input.bars,
			source: "matcher",
			barCount: 4,
			existingSections: [
				{ name: "Verse", bar: 1 },
				{ name: "Chorus", bar: 3 },
			],
		});
		expect(sent.startingChart).toContain("| D |");
		expect(draft.source).toBe("ai");
		expect(draft.timing?.chart).toEqual({ bars: 4, hash: chartHash(refined) });
		expect(draft.confidence?.bars).toHaveLength(4);
		expect(rateLimited).toHaveBeenCalledWith(`chart:${USER}`, 5, expect.any(Number));
	});

	it("an AI chart with another bar count drops the map and says so", async () => {
		data.getSongById.mockResolvedValue(song());
		aiDetect.draftChartWithAi.mockResolvedValue(answer("| D | G | A |\n"));
		const draft = await drafted(input);
		expect(draft.timing).toBeNull();
		expect(draft.confidence).toBeNull();
		expect(draft.diagnostics).toContainEqual({
			level: "warning",
			message: "The AI changed the bar count (3 for 4); the timing map was dropped.",
		});
	});

	it("the chord model's stored runs build the chart when it named the chords", async () => {
		aiDetect.aiAvailable.mockReturnValue(false);
		data.getSongById.mockResolvedValue(song());
		data.songDetectionsFor.mockResolvedValue({
			mixKey: "mix-1",
			chordsJson: {
				version: "v1",
				frameSec: 1,
				frames: 8,
				runs: [{ start: 0, end: 8, chord: "Bm", label: "B:min" }],
			},
		});
		const draft = await drafted({ ...input, source: "model" });
		expect(draft.chart).toContain("Bm");
		expect(draft.chart).not.toContain("| G |");
	});

	it("the browser's grid is the draft's bar starts, off the tracker", async () => {
		aiDetect.aiAvailable.mockReturnValue(false);
		data.getSongById.mockResolvedValue(song());
		await expect(drafted(input)).resolves.toMatchObject({
			barStarts: GRID,
			onTracker: false,
			gridNote: null,
		});
	});

	describe("on the beat tracker's bars", () => {
		/** Six bars of 3/4, a beat every half second: a bar every 1.5 s, against the song's 4/4 at 120. */
		const beatsOf = (perBar: number, bars: number) => {
			const beats = Array.from({ length: perBar * bars + 1 }, (_, i) => i * 0.5);
			return {
				version: "b1",
				duration: beats.at(-1)!,
				beats,
				downbeats: beats.filter((_, i) => i % perBar === 0),
			};
		};
		const RUNS = {
			version: "v1",
			frameSec: 1,
			frames: 9,
			runs: [{ start: 0, end: 9, chord: "Bm", label: "B:min" }],
		};
		const TRACKER_BARS = [0, 1.5, 3, 4.5, 6, 7.5, 9];
		const NOTE =
			"The recording plays 3/4 with a bar every 1.50 s; the song is set to 4/4 at 120 bpm (a bar every 2.00 s). The draft follows the recording, so its bar numbers will not match the player's count until the song's tempo and time signature are changed.";
		/** The draft with the tracker's fields. */
		const trackerDraft = (i: unknown) =>
			call(songs.draftChart, i) as Promise<{
				chart: string;
				source: string;
				timing: TimingMap | null;
				diagnostics: { level: string; message: string }[];
				barStarts: number[];
				onTracker: boolean;
				gridNote: string | null;
			}>;
		beforeEach(() => {
			data.getSongById.mockResolvedValue(song());
			data.songDetectionsFor.mockResolvedValue({
				mixKey: "mix-1",
				chordsJson: RUNS,
				beatsJson: beatsOf(3, 6),
			});
		});

		it("with the chord model's runs the draft stands on the tracker's bars, its note leading the diagnostics", async () => {
			aiDetect.aiAvailable.mockReturnValue(false);
			const draft = await trackerDraft({ ...input, source: "model" });
			expect(draft).toMatchObject({
				source: "built",
				barStarts: TRACKER_BARS,
				onTracker: true,
				gridNote: NOTE,
				timing: { chart: { bars: 6 }, end: 9 },
			});
			expect(draft.chart).toContain("time: 3/4");
			expect(draft.diagnostics[0]).toEqual({ level: "warning", message: NOTE });
		});

		it("no note when the tracker's bars are the song's", async () => {
			aiDetect.aiAvailable.mockReturnValue(false);
			data.songDetectionsFor.mockResolvedValue({
				mixKey: "mix-1",
				chordsJson: RUNS,
				beatsJson: beatsOf(4, 5),
			});
			const draft = await trackerDraft({ ...input, source: "model" });
			expect(draft).toMatchObject({
				barStarts: [0, 2, 4, 6, 8, 10],
				onTracker: true,
				gridNote: null,
			});
			expect(draft.diagnostics).not.toContainEqual(
				expect.objectContaining({ message: expect.stringContaining("The recording plays") }),
			);
		});

		it("ignored for the notes matcher's chords", async () => {
			aiDetect.aiAvailable.mockReturnValue(false);
			const draft = await trackerDraft(input);
			expect(draft).toMatchObject({ barStarts: GRID, onTracker: false, gridNote: null });
			expect(draft.chart).toContain("time: 4/4");
		});

		it("a reading too short to stand keeps the browser's grid", async () => {
			aiDetect.aiAvailable.mockReturnValue(false);
			data.songDetectionsFor.mockResolvedValue({
				mixKey: "mix-1",
				chordsJson: RUNS,
				beatsJson: beatsOf(3, 3),
			});
			await expect(trackerDraft({ ...input, source: "model" })).resolves.toMatchObject({
				barStarts: GRID,
				onTracker: false,
			});
		});

		it("the AI gets no tempo, the tracker's meter and no notes per bar; the note still leads", async () => {
			aiDetect.draftChartWithAi.mockResolvedValue(answer("| Bm | Bm |\n"));
			const draft = await trackerDraft({ ...input, source: "model" });
			expect(aiDetect.draftChartWithAi.mock.calls[0][0]).toMatchObject({
				tempo: null,
				key: "D major",
				meter: "3/4",
				bars: [],
				source: "model",
				barCount: 6,
			});
			expect(draft).toMatchObject({
				source: "ai",
				barStarts: TRACKER_BARS,
				onTracker: true,
				gridNote: NOTE,
				timing: null,
			});
			expect(draft.diagnostics[0]).toEqual({ level: "warning", message: NOTE });
			expect(draft.diagnostics.at(-1)).toEqual({
				level: "warning",
				message: "The AI changed the bar count (2 for 6); the timing map was dropped.",
			});
		});
	});
});

describe("saveChartDraft keeps the draft's timing map beside the chart", () => {
	const built = chartFromDetections({
		grid: { bars: [0, 2, 4] },
		chords: { runs: [{ start: 0, end: 4, symbol: "C" }] },
		meter: "4/4",
	});
	beforeEach(() => {
		asEditorOf(ACCOUNT);
		data.getSongById.mockResolvedValue({ chartMarkdown: "" });
		data.saveSongDoc.mockResolvedValue({ ok: true, version: 2, changed: true });
	});

	it("a map that checks against the stored chart is kept, with its confidence", async () => {
		await call(songs.saveChartDraft, {
			id: SONG,
			markdown: built.chart,
			timing: built.timing,
			confidence: built.confidence,
		});
		expect(data.setChartTiming).toHaveBeenCalledWith(ACCOUNT, SONG, built.timing, built.confidence);
	});

	it("a map made for another chart is not kept", async () => {
		await call(songs.saveChartDraft, {
			id: SONG,
			markdown: "| D | E |\n",
			timing: built.timing,
			confidence: built.confidence,
		});
		expect(data.saveSongDoc).toHaveBeenCalled();
		expect(data.setChartTiming).not.toHaveBeenCalled();
	});

	it("a confidence of the wrong shape or bar count is left out; the map stays", async () => {
		const confidence = { ...built.confidence, bars: [] };
		await call(songs.saveChartDraft, {
			id: SONG,
			markdown: built.chart,
			timing: built.timing,
			confidence,
		});
		expect(data.setChartTiming).toHaveBeenCalledWith(ACCOUNT, SONG, built.timing, null);
	});

	it("no map, nothing stored beside the chart", async () => {
		await call(songs.saveChartDraft, { id: SONG, markdown: built.chart });
		expect(data.setChartTiming).not.toHaveBeenCalled();
	});
});

describe("saveChartTiming", () => {
	beforeEach(() => asEditorOf(ACCOUNT));
	it("400 for a map that does not fit the stored chart", async () => {
		data.getSongById.mockResolvedValue({ chartMarkdown: "| C | G |\n" });
		await expect(
			call(songs.saveChartTiming, { id: SONG, timing: TIMING_ONE_BAR }),
		).rejects.toMatchObject(httpError(400));
		await expect(
			call(songs.saveChartTiming, { id: SONG, timing: { format: "nope" } }),
		).rejects.toMatchObject(httpError(400));
		expect(data.setChartTiming).not.toHaveBeenCalled();
	});
});

describe("chartBarsOf gives the chart's text with its bars", () => {
	beforeEach(() => {
		asEditorOf(ACCOUNT);
		data.songForMix.mockResolvedValue({
			accountId: ACCOUNT,
			changes: [
				{ kind: "tempo", start: 0, value: "120" },
				{ kind: "meter", start: 0, value: "4/4" },
			],
		});
	});
	it("the song's own chart: its markdown, source chart", async () => {
		data.scoreForAi.mockResolvedValue({ kind: "chart", markdown: "| C | G |\n" });
		const out = (await call(songs.chartBarsOf, { id: SONG })) as Record<string, unknown>;
		expect(out).toMatchObject({ source: "chart", text: "| C | G |\n" });
		expect(out.bars).toHaveLength(2);
	});
	it("a PDF or image score's read: the read's text, source summary", async () => {
		data.scoreForAi.mockResolvedValue({ kind: "pdf", chartRead: "| D | A | G |\n" });
		const out = (await call(songs.chartBarsOf, { id: SONG })) as Record<string, unknown>;
		expect(out).toMatchObject({ source: "summary", text: "| D | A | G |\n" });
		expect(out.bars).toHaveLength(3);
	});
	it("a score not read yet, or MusicXML, gives a reason and no text", async () => {
		data.scoreForAi.mockResolvedValue({ kind: "image", chartRead: null });
		await expect(call(songs.chartBarsOf, { id: SONG })).resolves.toEqual({
			bars: null,
			reason: "unread",
		});
		data.scoreForAi.mockResolvedValue({ kind: "musicxml" });
		await expect(call(songs.chartBarsOf, { id: SONG })).resolves.toEqual({
			bars: null,
			reason: "musicxml",
		});
	});
});

describe("useChartlessGrid", () => {
	beforeEach(() => asEditorOf(ACCOUNT));
	it("404 when the song is gone; a tempo outside 20 to 400 or a negative start is refused", async () => {
		data.setSongStartAndTempo.mockResolvedValue(false);
		await expect(
			call(songs.useChartlessGrid, { id: SONG, startAt: 0, bpm: 120 }),
		).rejects.toMatchObject(httpError(404));
		data.setSongStartAndTempo.mockClear();
		await expect(
			call(songs.useChartlessGrid, { id: SONG, startAt: 0, bpm: 500 }),
		).rejects.toThrow();
		await expect(
			call(songs.useChartlessGrid, { id: SONG, startAt: -1, bpm: 120 }),
		).rejects.toThrow();
		expect(data.setSongStartAndTempo).not.toHaveBeenCalled();
	});
});

describe("setChartColumns", () => {
	beforeEach(() => asEditorOf(ACCOUNT));
	it("404 when the song is gone; the columns must be shared or row", async () => {
		data.setSongChartColumns.mockResolvedValue(false);
		await expect(
			call(songs.setChartColumns, { id: SONG, columns: "shared" }),
		).rejects.toMatchObject(httpError(404));
		data.setSongChartColumns.mockClear();
		await expect(call(songs.setChartColumns, { id: SONG, columns: "bar" })).rejects.toThrow();
		expect(data.setSongChartColumns).not.toHaveBeenCalled();
	});
});

describe("setChartTimingUse", () => {
	beforeEach(() => asEditorOf(ACCOUNT));
	it("404 when the song is gone; the switch must be a boolean", async () => {
		data.setUseChartTiming.mockResolvedValue(false);
		await expect(call(songs.setChartTimingUse, { id: SONG, use: false })).rejects.toMatchObject(
			httpError(404),
		);
		await expect(call(songs.setChartTimingUse, { id: SONG, use: "yes" })).rejects.toThrow();
	});
});

describe("setDemoNotes", () => {
	it("notes over the limit are a field error on notes, from the schema or the data layer", async () => {
		asEditorOf(ACCOUNT);
		await expect(
			call(songs.setDemoNotes, { id: DEMO, notes: "x".repeat(DEMO_NOTES_MAX + 1) }),
		).rejects.toMatchObject({ issues: [{ message: DEMO_NOTES_TOO_LONG }] });
		data.setDemoNotes.mockResolvedValue("too-long");
		await expect(call(songs.setDemoNotes, { id: DEMO, notes: "ok" })).rejects.toMatchObject({
			issues: [{ path: ["notes"], message: DEMO_NOTES_TOO_LONG }],
		});
	});
	it("an empty field clears the notes; 404 when the data layer finds no demo", async () => {
		asEditorOf(ACCOUNT);
		data.setDemoNotes.mockResolvedValue(true);
		await expect(call(songs.setDemoNotes, { id: DEMO })).resolves.toEqual({ saved: true });
		expect(data.setDemoNotes).toHaveBeenCalledWith(ACCOUNT, DEMO, "");
		data.setDemoNotes.mockResolvedValue(false);
		await expect(call(songs.setDemoNotes, { id: DEMO, notes: "x" })).rejects.toMatchObject(
			httpError(404),
		);
	});
});
