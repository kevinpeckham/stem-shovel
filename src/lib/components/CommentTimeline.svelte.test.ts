import { fakeEngine } from "../../../tests/helpers/fakeEngine";
import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import CommentTimeline from "./CommentTimeline.svelte";

const waves = vi.hoisted(() => ({ of: vi.fn<(url: string) => null>(() => null) }));
vi.mock("#lib/audio/stemWaves.svelte.js", () => ({ stemWaves: waves }));

const card = createRawSnippet((id: () => string) => ({
	render: () => `<p data-testid="card">comment ${id()}</p>`,
}));
const engine = () => fakeEngine({ duration: 100, mixPeaks: [0.1, 0.5, 0.9, 0.2] } as never);

describe("CommentTimeline", () => {
	test("a member with no comments yet is told how to leave one", () => {
		render(CommentTimeline, { props: { engine: engine(), comments: [], card, canComment: true } });
		expect(screen.getByText(/⌘-click/)).toBeInTheDocument();
		expect(screen.getByRole("group", { name: "Comments on the timeline" })).toBeInTheDocument();
	});
	test("a visitor sees no hint", () => {
		render(CommentTimeline, { props: { engine: engine(), comments: [], card } });
		expect(screen.queryByText(/⌘-click/)).toBeNull();
	});
	test("each located comment is an icon at its position; clicking opens its card and marks the spot", async () => {
		const user = userEvent.setup();
		render(CommentTimeline, {
			props: {
				engine: engine(),
				comments: [
					{ id: "c1", title: "Bridge dynamics", at: 25 },
					{ id: "c2", title: "Outro", at: 75 },
				],
				card,
			},
		});
		const icon = screen.getByRole("button", { name: "Comment: Bridge dynamics" });
		expect(icon.parentElement).toHaveStyle({ left: "25%" });
		expect(screen.queryByTestId("card")).toBeNull();
		await user.click(icon);
		expect(screen.getByTestId("card")).toHaveTextContent("comment c1");
		expect(icon).toHaveAttribute("aria-expanded", "true");
		await user.keyboard("{Escape}");
		expect(screen.queryByTestId("card")).toBeNull();
	});
	test("a click on the row goes there and lets go of the selection", async () => {
		const user = userEvent.setup();
		const seek = vi.fn();
		render(CommentTimeline, {
			props: {
				engine: fakeEngine({
					duration: 100,
					mixPeaks: [0.1, 0.5],
					loop: { start: 10, end: 20 },
					seek,
				} as never),
				comments: [],
				card,
			},
		});
		const row = screen.getByRole("slider", { name: "Mix position" });
		row.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 28 }) as DOMRect;
		await user.pointer({ target: row, coords: { clientX: 50, clientY: 10 }, keys: "[MouseLeft]" });
		expect(seek).toHaveBeenLastCalledWith(25, { deselect: true });
		await user.keyboard("{End}");
		expect(seek).toHaveBeenLastCalledWith(100, { deselect: false });
	});
	test("a drag across the row selects the stretch, and its release sends the stem player's playhead to the stretch's start", async () => {
		const goToSelection = vi.fn();
		const setLoop = vi.fn();
		render(CommentTimeline, {
			props: {
				engine: fakeEngine({
					duration: 100,
					mixPeaks: [0.1, 0.5],
					setLoop,
					goToSelection,
				} as never),
				comments: [],
				card,
			},
		});
		const row = screen.getByRole("slider", { name: "Mix position" });
		row.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 28 }) as DOMRect;
		row.setPointerCapture = () => {};
		await fireEvent.pointerDown(row, { pointerId: 1, button: 0, clientX: 50 });
		await fireEvent.pointerMove(row, { pointerId: 1, clientX: 100 });
		expect(setLoop).toHaveBeenLastCalledWith({ start: 25, end: 50 });
		await fireEvent.pointerUp(row, { pointerId: 1 });
		expect(goToSelection).toHaveBeenCalledTimes(1);
	});
	test("a player with no such move (a mix's, a session recording's) is left where it was on release", async () => {
		const setLoop = vi.fn();
		const seek = vi.fn();
		const source = { duration: 100, position: 0, mixPeaks: [0.1, 0.5], stems: [], seek, setLoop };
		render(CommentTimeline, { props: { engine: source, comments: [], card } });
		const row = screen.getByRole("slider", { name: "Mix position" });
		row.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 28 }) as DOMRect;
		row.setPointerCapture = () => {};
		await fireEvent.pointerDown(row, { pointerId: 1, button: 0, clientX: 50 });
		await fireEvent.pointerMove(row, { pointerId: 1, clientX: 100 });
		await fireEvent.pointerUp(row, { pointerId: 1 });
		expect(setLoop).toHaveBeenCalled();
		expect(seek).not.toHaveBeenCalled();
	});
	test("⌘-click, Ctrl-click and right-click on the row ask the page for its menu at that spot", async () => {
		const user = userEvent.setup();
		const oncontext = vi.fn();
		render(CommentTimeline, { props: { engine: engine(), comments: [], card, oncontext } });
		const row = screen.getByRole("slider", { name: "Mix position" });
		row.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 28 }) as DOMRect;
		await user.pointer({ target: row, coords: { clientX: 50, clientY: 10 }, keys: "[MouseLeft]" });
		expect(oncontext).not.toHaveBeenCalled(); // a plain click seeks
		await user.keyboard("{Meta>}");
		await user.pointer({ target: row, coords: { clientX: 50, clientY: 10 }, keys: "[MouseLeft]" });
		await user.keyboard("{/Meta}");
		expect(oncontext).toHaveBeenLastCalledWith(25, 50, 10); // a quarter of a 100 s mix
		await user.pointer({
			target: row,
			coords: { clientX: 150, clientY: 10 },
			keys: "[MouseRight]",
		});
		expect(oncontext).toHaveBeenLastCalledWith(75, 150, 10);
	});
	test("zoomed in, icons sit at their seconds in view, those outside it are hidden, and a click maps through the view", async () => {
		const user = userEvent.setup();
		const oncontext = vi.fn();
		render(CommentTimeline, {
			props: {
				engine: engine(),
				comments: [
					{ id: "c1", title: "Bridge dynamics", at: 25 },
					{ id: "c2", title: "Outro", at: 75 },
				],
				card,
				oncontext,
				view: { start: 50, end: 100 },
			},
		});
		expect(screen.queryByRole("button", { name: "Comment: Bridge dynamics" })).toBeNull();
		expect(screen.getByRole("button", { name: "Comment: Outro" }).parentElement).toHaveStyle({
			left: "50%",
		});
		const row = screen.getByRole("slider", { name: "Mix position" });
		row.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 28 }) as DOMRect;
		await user.pointer({ target: row, coords: { clientX: 50, clientY: 10 }, keys: "[MouseRight]" });
		expect(oncontext).toHaveBeenLastCalledWith(62.5, 50, 10);
	});
	describe('the mix\'s detail peaks (docs/stem-engine.md "Detail for a streamed stem")', () => {
		const stems = [
			{ peaks: [0.5], duration: 100, waveUrl: "https://b/a.wave" },
			{ peaks: [0.5], duration: 100, waveUrl: "https://b/b.wave" },
		];
		const streamed = () =>
			fakeEngine({ duration: 100, mixPeaks: [0.1, 0.9], mode: "streamed", stems } as never);

		test("zoomed in on a streamed song, the row asks for every stem's file", () => {
			waves.of.mockClear();
			render(CommentTimeline, {
				props: { engine: streamed(), comments: [], card, view: { start: 50, end: 100 } },
			});
			expect(waves.of.mock.calls.map((c) => c[0])).toEqual([
				"https://b/a.wave",
				"https://b/b.wave",
			]);
		});
		test("at fit nothing is fetched", () => {
			waves.of.mockClear();
			render(CommentTimeline, { props: { engine: streamed(), comments: [], card } });
			expect(waves.of).not.toHaveBeenCalled();
		});
	});
});
