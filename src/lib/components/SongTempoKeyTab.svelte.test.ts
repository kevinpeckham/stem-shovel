import { fireEvent, render, screen } from "@testing-library/svelte";
import type { TimingMap } from "@barmark/sync";
import { createRawSnippet } from "svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import type { StemEngine } from "#lib/audio/engine.svelte.js";
import { barGrid, secondsAtBar, type BarGrid } from "#lib/audio/measures.js";

/** The settings' Tempo & key tab over real state instances; the remote functions are never reached. */
const h = vi.hoisted(() => ({
	setChartTimingUse: vi.fn(async (input: unknown) => ({ input })),
	clearChartTiming: vi.fn(async (input: unknown) => ({ input })),
	useChartlessGrid: vi.fn(async (input: { startAt: number; bpm: number }) => ({
		startAt: input.startAt,
		bpm: input.bpm,
	})),
	refreshAll: vi.fn(async () => {}),
	notify: vi.fn(),
	useSongSettings: vi.fn(async (_input: { id: string }) => {}),
}));
vi.mock("#lib/remote/songs.remote.js", () => ({
	setChartTimingUse: h.setChartTimingUse,
	clearChartTiming: h.clearChartTiming,
	useChartlessGrid: h.useChartlessGrid,
}));
vi.mock("#lib/remote/files.remote.js", () => ({}));
vi.mock("#lib/remote/arrangements.remote.js", async () => {
	const { fakeRemoteForm } = await import("../../../tests/helpers/fakeRemoteForm");
	return { useSongSettings: h.useSongSettings, saveArrangementSpan: fakeRemoteForm() };
});
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: h.notify }));
vi.mock("$app/navigation", () => ({ refreshAll: h.refreshAll }));

const { default: SongTempoKeyTab } = await import("./SongTempoKeyTab.svelte");
const { SongChanges } = await import("#lib/state/songChanges.svelte.js");
const { SongCheck } = await import("#lib/state/songCheck.svelte.js");
const { SongChordDraft } = await import("#lib/state/songChordDraft.svelte.js");

function setup(
	saved: SongChange[] = [{ kind: "tempo", start: 0, value: "120" }],
	posGrid: BarGrid | null = null,
) {
	const song = { id: "song1", changes: saved, sections: [], startAt: null };
	const engine = null as StemEngine | null;
	const changes = new SongChanges({
		song: () => song,
		posCtx: () => ({ fps: 25, grid: posGrid }),
		onsaved: async () => {},
	});
	const chordDraft = new SongChordDraft({
		songId: () => song.id,
		engine: () => engine,
		grid: () => null,
		aiAvailable: () => true,
		startAt: () => null,
		ensureGrid: async () => true,
		onsaved: async () => {},
		hasSections: () => false,
	});
	const check = new SongCheck({
		song: () => song,
		engine: () => engine,
		aiAvailable: () => true,
		hasScore: () => true,
		changes,
		onsaved: async () => {},
		showTab: () => {},
	});
	changes.reset();
	const props = {
		changes,
		chordDraft,
		check,
		engine,
		grid: null,
		hasScore: true,
		aiAvailable: true,
		noAi: false,
		canReview: false,
		onreview: () => {},
		draftCard: createRawSnippet(() => ({ render: () => "<div>draft card</div>" })),
		songId: song.id,
		timing: null as TimingMap | null,
		useTiming: false,
		savedChanges: [] as SongChange[],
		startAt: null as number | null,
	};
	return { changes, chordDraft, check, props };
}

/** @barmark/listen's placed grid: bar one at 0.5 s, a comb bar of 1.8 s in 4/4. */
const PLACED = {
	grid: { bars: [0.5, 2.3, 4.1, 5.9] },
	pickup: null,
	reading: {
		comb: { period: 1.8, phase: 0.5, score: 1 },
		lattice: { anchor: 0.5, beat: 0.45, period: 1.8, beatsPerBar: 4 },
		witnesses: [],
		scores: [0, 4, 0, 0],
		cls: 1,
		decided: true,
		byStart: false,
	},
};

describe("SongTempoKeyTab", () => {
	test("the actions and the song's rows; Scan and Detect wait for the stems", () => {
		const { props } = setup();
		render(SongTempoKeyTab, { props });
		expect(screen.getByRole("button", { name: "Scan stems" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Detect chords" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Ask AI to check" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Add change" })).toBeEnabled();
		expect(screen.getByLabelText("Value")).toHaveValue("120");
	});

	test("the chord card, with its hedge, when the draft has chords; the draft card when it has a draft", () => {
		const { props, chordDraft } = setup();
		chordDraft.chordSegments = [{ bar: 1, bars: 2, start: 0, chord: "D", confidence: 1 }];
		chordDraft.draft = {
			sections: [],
			progressions: [],
			chords: "",
			chart: "",
			notes: "",
			chartHtml: "",
		};
		render(SongTempoKeyTab, { props });
		expect(screen.getByRole("button", { name: "Draft chart with AI" })).toBeEnabled();
		expect(screen.getByText(/A rough read: on a real recording about half the bars/)).toBeTruthy();
		expect(screen.getByText("draft card")).toBeTruthy();
	});

	test("the chord card's hedge follows the chords' source", () => {
		const { props, chordDraft } = setup();
		chordDraft.chordSegments = [{ bar: 1, bars: 2, start: 0, chord: "D", confidence: 1 }];
		chordDraft.chordSource = "model";
		render(SongTempoKeyTab, { props });
		expect(screen.getByText(/Read from the mix by the chord model/)).toBeTruthy();
		expect(screen.queryByText(/A rough read/)).toBeNull();
	});

	test("the song-check card when the AI has answered", () => {
		const { props, check } = setup();
		check.aiAnswer = {
			tempo: 96,
			tempoChanges: [],
			meter: "4/4",
			key: "C major",
			keyChanges: [],
			notes: "",
		};
		render(SongTempoKeyTab, { props });
		expect(screen.getByText(/The AI read the chart and listened/)).toBeTruthy();
		expect(screen.getByText("96 bpm · C major · 4/4")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Use these" })).toBeEnabled();
	});

	test("Bar timing without a map says how to make one, and offers nothing", () => {
		const { props } = setup();
		render(SongTempoKeyTab, { props });
		const block = document.querySelector("[data-chart-timing]")!;
		expect(block.textContent).toContain(
			"No timing map yet: draft a chart from the detected chords, or place the chart from the stems.",
		);
		expect(screen.queryByRole("button", { name: "Follow it" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Forget" })).toBeNull();
	});

	test("Bar timing with a map: Follow it, Following · Stop and Forget", async () => {
		const timing: TimingMap = {
			format: "barmark-timing",
			version: 1,
			chart: { bars: 2, hash: "h" },
			source: "aligned",
			bars: [
				{ bar: 1, start: 0 },
				{ bar: 2, start: 2 },
			],
			end: 4,
		};
		const { props } = setup();
		const view = render(SongTempoKeyTab, { props: { ...props, timing } });
		expect(screen.getByText("2 bars from the aligned chart.")).toBeTruthy();
		await fireEvent.click(screen.getByRole("button", { name: "Follow it" }));
		expect(h.setChartTimingUse).toHaveBeenCalledWith({ id: "song1", use: true });
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledWith("Following the chart's timing"));
		expect(h.refreshAll).toHaveBeenCalled();
		view.unmount();

		const declared: SongChange[] = [
			{ kind: "tempo", start: 0, value: "132" },
			{ kind: "meter", start: 0, value: "4/4" },
		];
		const withTempo = render(SongTempoKeyTab, {
			props: { ...props, timing, savedChanges: declared, startAt: 0 },
		});
		expect(
			screen.getByText(
				"2 bars from the aligned chart: bar 1 at 0:00, bars 2.0 s (the tempo says 1.82 s).",
			),
		).toBeTruthy();
		withTempo.unmount();

		render(SongTempoKeyTab, { props: { ...props, timing, useTiming: true } });
		await fireEvent.click(screen.getByRole("button", { name: "Following · Stop" }));
		expect(h.setChartTimingUse).toHaveBeenLastCalledWith({ id: "song1", use: false });
		vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
		await fireEvent.click(screen.getByRole("button", { name: "Forget" }));
		expect(h.clearChartTiming).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByRole("button", { name: "Forget" }));
		expect(h.clearChartTiming).toHaveBeenCalledWith({ id: "song1" });
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledWith("Timing map forgotten"));
	});
	test("Use as start of bar 1 writes the placement's bar one and tempo, then refreshes", async () => {
		const { changes, chordDraft, props } = setup();
		chordDraft.chordSegments = [{ bar: 1, bars: 3, start: 0.5, chord: "C", confidence: 1 }];
		chordDraft.placement = PLACED;
		const onstartset = vi.fn();
		render(SongTempoKeyTab, { props: { ...props, onstartset } });
		await fireEvent.click(screen.getByRole("button", { name: "Use as start of bar 1" }));
		expect(h.useChartlessGrid).toHaveBeenCalledWith({
			id: "song1",
			arrangementId: null,
			startAt: 0.5,
			bpm: 133.33,
		});
		await vi.waitFor(() =>
			expect(h.notify).toHaveBeenCalledWith("Start of bar 1 set to 0:00.5, tempo 133.33 bpm"),
		);
		expect(h.refreshAll).toHaveBeenCalled();
		expect(onstartset).toHaveBeenCalledOnce();
		expect(changes.rows[0]!.value).toBe("120");
	});

	test("a tempo row under a compound meter offers its unit, with the hint under the rows", async () => {
		const { changes, props } = setup();
		render(SongTempoKeyTab, { props });
		expect(screen.queryByLabelText("Tempo unit")).toBeNull();
		changes.rows.push({
			time: "00:00:00.00",
			shown: "",
			seconds: null,
			kind: "meter",
			value: "6/8",
		});
		await vi.waitFor(() => expect(screen.getByLabelText("Tempo unit")).toBeTruthy());
		const unit = screen.getByLabelText<HTMLSelectElement>("Tempo unit");
		expect([...unit.options].map((o) => o.text)).toEqual(["eighth notes", "dotted quarters"]);
		expect(
			screen.getByText(
				"In 6/8 the tempo counts eighth notes: 120 is 40 dotted quarters a minute. Pick the unit you count in.",
			),
		).toBeTruthy();
		await fireEvent.change(unit, { target: { value: "dotted" } });
		expect(changes.rows[0]!.unit).toBe("dotted");
		changes.rows[1]!.value = "4/4";
		await vi.waitFor(() => expect(screen.queryByLabelText("Tempo unit")).toBeNull());
		expect(screen.queryByText(/the tempo counts/)).toBeNull();
	});

	test("on Main nothing about arrangements shows", () => {
		const { props } = setup();
		render(SongTempoKeyTab, { props });
		expect(document.querySelector("[data-arrangement-settings]")).toBeNull();
		expect(document.querySelector("[data-arrangement-span]")).toBeNull();
	});

	test("an alternate that inherits says so, and edits its own start and end here", () => {
		const { props } = setup();
		render(SongTempoKeyTab, {
			props: { ...props, onAlternate: true, arrangementId: "arr1", settingsOwn: false },
		});
		expect(
			document.querySelector("[data-arrangement-settings]")?.textContent?.replace(/\s+/g, " "),
		).toContain(
			"This arrangement uses the song's tempo, key, time signature and start of bar 1. Change any of them here to give it its own.",
		);
		expect(screen.queryByRole("button", { name: "Use the song's settings" })).toBeNull();
		expect(screen.getByRole("form", { name: "Arrangement start and end" })).toBeTruthy();
		expect(screen.getByLabelText("Start of bar 1")).toBeTruthy();
		expect(screen.getByLabelText("End")).toBeTruthy();
	});

	test("an alternate with its own settings goes back to the song's after a confirmation; the timing map is not offered", async () => {
		const timing: TimingMap = {
			format: "barmark-timing",
			version: 1,
			chart: { bars: 2, hash: "h" },
			source: "aligned",
			bars: [
				{ bar: 1, start: 0 },
				{ bar: 2, start: 2 },
			],
			end: 4,
		};
		const { props, changes } = setup();
		const reset = vi.spyOn(changes, "reset");
		render(SongTempoKeyTab, {
			props: { ...props, timing, onAlternate: true, arrangementId: "arr1", settingsOwn: true },
		});
		expect(document.querySelector("[data-arrangement-settings]")?.textContent).toContain(
			"This arrangement has its own tempo, key, time signature and start of bar 1.",
		);
		expect(screen.queryByRole("button", { name: "Follow it" })).toBeNull();
		expect(document.querySelector("[data-chart-timing]")?.textContent).toContain(
			"This arrangement counts bars on its own tempo and start of bar 1.",
		);
		const confirm = vi
			.spyOn(window, "confirm")
			.mockReturnValueOnce(false)
			.mockReturnValueOnce(true);
		await fireEvent.click(screen.getByRole("button", { name: "Use the song's settings" }));
		expect(h.useSongSettings).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByRole("button", { name: "Use the song's settings" }));
		expect(confirm).toHaveBeenCalledTimes(2);
		expect(h.useSongSettings).toHaveBeenCalledWith({ id: "arr1" });
		await vi.waitFor(() =>
			expect(h.notify).toHaveBeenCalledWith("Arrangement now uses the song's settings"),
		);
		expect(h.refreshAll).toHaveBeenCalled();
		expect(reset).toHaveBeenCalled();
	});

	test("Use as start of bar 1 on an alternate writes the alternate's", async () => {
		const { chordDraft, props } = setup();
		chordDraft.chordSegments = [{ bar: 1, bars: 3, start: 0.5, chord: "C", confidence: 1 }];
		chordDraft.placement = PLACED;
		render(SongTempoKeyTab, {
			props: { ...props, onAlternate: true, arrangementId: "arr1" },
		});
		await fireEvent.click(screen.getByRole("button", { name: "Use as start of bar 1" }));
		expect(h.useChartlessGrid).toHaveBeenLastCalledWith({
			id: "song1",
			arrangementId: "arr1",
			startAt: 0.5,
			bpm: 133.33,
		});
	});
});

describe("SongTempoKeyTab, Snap to bars", () => {
	// 180 bpm 4/4 from 1.6665: a bar is 1.3333 s.
	const own: SongChange[] = [
		{ kind: "tempo", start: 0, value: "180" },
		{ kind: "meter", start: 0, value: "4/4" },
		{ kind: "key", start: 0, value: "E" },
	];
	const grid = barGrid(own, 1.6665)!;

	test("says a key change sits off its bar line, and moves it when pressed", async () => {
		const { props, changes } = setup(
			[...own, { kind: "key", start: secondsAtBar(grid, 9) + 0.0392, value: "G" }],
			grid,
		);
		render(SongTempoKeyTab, { props });
		expect(changes.rows[3]!.time).toBe("9 | 1 | 0.118");
		expect(
			screen.getByText(/1 key change sits a fraction of a beat off its bar line/),
		).toBeTruthy();
		await fireEvent.click(screen.getByRole("button", { name: "Snap to bars" }));
		expect(changes.rows[3]!.time).toBe("9 | 1");
		expect(screen.queryByRole("button", { name: "Snap to bars" })).toBeNull();
	});

	test("offers nothing when the key changes are on their bar lines", () => {
		const { props } = setup(
			[...own, { kind: "key", start: secondsAtBar(grid, 9), value: "G" }],
			grid,
		);
		render(SongTempoKeyTab, { props });
		expect(screen.queryByRole("button", { name: "Snap to bars" })).toBeNull();
	});
});
