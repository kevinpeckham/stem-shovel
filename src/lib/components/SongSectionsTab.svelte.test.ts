import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import { barGrid, secondsAtBar, type BarGrid } from "#lib/audio/measures.js";
import type { SongSection } from "#lib/val/SongSectionSchema.js";

/** The settings' Sections tab over real state instances; the remote functions are never reached. */
vi.mock("#lib/remote/songs.remote.js", () => ({}));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const { default: SongSectionsTab } = await import("./SongSectionsTab.svelte");
const { SongChanges } = await import("#lib/state/songChanges.svelte.js");
const { SongSections } = await import("#lib/state/songSections.svelte.js");

function setup(grid: BarGrid | null = null, saved: SongSection[] = [{ name: "Intro", start: 0 }]) {
	const song = { id: "song1", changes: [], sections: saved };
	const changes = new SongChanges({
		song: () => song,
		posCtx: () => ({ fps: 25, grid }),
		onsaved: async () => {},
	});
	const sections = new SongSections({
		song: () => song,
		grid: () => grid,
		hasScore: () => true,
		changes,
		alignChart: async () => ({ reason: "none" }),
		onsaved: async () => {},
	});
	sections.reset();
	const props = { sections, changes, hasScore: true, aiAvailable: true };
	return { sections, props };
}

describe("SongSectionsTab", () => {
	test("Detect, Place from chart and the song's rows", () => {
		const { props } = setup();
		render(SongSectionsTab, { props });
		expect(screen.getByRole("button", { name: "Detect" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Place from chart" })).toBeEnabled();
		expect(screen.getByLabelText("Section name")).toHaveValue("Intro");
		expect(screen.getByLabelText("Start time")).toHaveValue("00:00:00.00");
		expect(screen.queryByLabelText("Section index")).toBeNull();
	});

	test("the answer card with Use these when the instance holds an answer", () => {
		const { props, sections } = setup();
		sections.answer = { sections: [{ at: 0, name: "Verse" }], notes: "" };
		render(SongSectionsTab, { props });
		expect(screen.getByText(/The AI read the chart and listened/)).toBeTruthy();
		expect(screen.getByText("Verse at 00:00:00.00")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Use these" })).toBeEnabled();
	});

	test("the error line when the instance has one", () => {
		const { props, sections } = setup();
		sections.error = "Something went wrong";
		render(SongSectionsTab, { props });
		expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
	});

	test("Add row adds a row with a name of its own, focused and selected so typing replaces it", async () => {
		const { props } = setup();
		render(SongSectionsTab, { props });
		await fireEvent.click(screen.getByRole("button", { name: "Add row" }));
		const names = screen.getAllByLabelText("Section name") as HTMLInputElement[];
		expect(names.map((el) => el.value)).toEqual(["Intro", "Section 2"]);
		expect(names[1]).toHaveFocus();
		expect([names[1]!.selectionStart, names[1]!.selectionEnd]).toEqual([0, "Section 2".length]);
	});

	test("the first row of a song with no sections is Intro, as a value", async () => {
		const { props } = setup(null, []);
		render(SongSectionsTab, { props });
		await fireEvent.click(screen.getByRole("button", { name: "Add row" }));
		expect(screen.getByLabelText("Section name")).toHaveValue("Intro");
	});

	test('an emptied name reads as a prompt, not as a name: the hint is "Section name", not "Intro"', () => {
		const { props } = setup();
		render(SongSectionsTab, { props });
		expect(screen.getByLabelText("Section name")).toHaveAttribute("placeholder", "Section name");
	});

	test("a saved row is not taken for a new one: nothing is focused when the tab opens", () => {
		const { props } = setup();
		render(SongSectionsTab, { props });
		expect(screen.getByLabelText("Section name")).not.toHaveFocus();
	});
});

describe("SongSectionsTab, Snap to bars", () => {
	// 180 bpm 4/4 from 1.6665: a bar is 1.3333 s.
	const grid = barGrid(
		[
			{ kind: "tempo", start: 0, value: "180" },
			{ kind: "meter", start: 0, value: "4/4" },
		],
		1.6665,
	)!;
	const bar = (n: number) => secondsAtBar(grid, n);
	const starts = () =>
		screen.getAllByLabelText("Start time").map((el) => (el as HTMLInputElement).value);

	test("says how many starts sit off their bar lines, and moves them when pressed", async () => {
		const { props } = setup(grid, [
			{ name: "Verse", start: bar(5) },
			{ name: "Bridge", start: bar(9) + 0.0392 },
			{ name: "Solo", start: bar(17) + 0.0392 },
		]);
		render(SongSectionsTab, { props });
		expect(starts()).toEqual(["5 | 1", "9 | 1 | 0.118", "17 | 1 | 0.118"]);
		expect(screen.getByText(/2 starts sit a fraction of a beat off their bar lines/)).toBeTruthy();
		await fireEvent.click(screen.getByRole("button", { name: "Snap to bars" }));
		expect(starts()).toEqual(["5 | 1", "9 | 1", "17 | 1"]);
		expect(screen.queryByRole("button", { name: "Snap to bars" })).toBeNull();
	});

	test("offers nothing when every start is on its bar line, or the song has no bars", () => {
		const on = setup(grid, [{ name: "Verse", start: bar(5) }]);
		const { unmount } = render(SongSectionsTab, { props: on.props });
		expect(screen.queryByRole("button", { name: "Snap to bars" })).toBeNull();
		unmount();
		const none = setup(null, [{ name: "Bridge", start: bar(9) + 0.0392 }]);
		render(SongSectionsTab, { props: none.props });
		expect(screen.queryByRole("button", { name: "Snap to bars" })).toBeNull();
	});
});
