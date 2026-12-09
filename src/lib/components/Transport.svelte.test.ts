import { fakeEngine } from "../../../tests/helpers/fakeEngine";
import { chartHash } from "@barmark/sync";
import { songGrid } from "#lib/utils/barGridOfTiming.js";
import { barGrid } from "#lib/audio/measures.js";
import { readout } from "#lib/audio/readout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import Transport from "./Transport.svelte";

// The editor's rows save through a remote function; nothing here saves.
vi.mock("#lib/remote/songs.remote.js", () => ({ saveChanges: vi.fn(async () => {}) }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const grid = barGrid(
	[
		{ kind: "tempo", start: 0, value: "120" },
		{ kind: "meter", start: 0, value: "4/4" },
	],
	0,
);

describe("Transport", () => {
	// The readout choice is module state shared by every test; start each one on automatic.
	beforeEach(() => {
		readout.mode = null;
		localStorage.clear();
	});
	test("Play is disabled until every stem has decoded", () => {
		render(Transport, { props: { engine: fakeEngine({ status: "loading" }) } });
		expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
	});
	test("the readout shows the position as timecode by default", () => {
		render(Transport, { props: { engine: fakeEngine({ position: 88.25 }), fps: 25 } });
		expect(screen.getByRole("button", { name: /Readout format/ })).toHaveTextContent("01:28:06.20");
	});
	test("with a tempo and meter the readout defaults to bars; a click toggles to timecode and back", async () => {
		const user = userEvent.setup();
		render(Transport, { props: { engine: fakeEngine({ position: 88.25 }), grid, fps: 25 } });
		const button = screen.getByRole("button", { name: /Readout format/ });
		expect(button).toHaveTextContent("45 | 1");
		await user.click(button);
		expect(button).toHaveTextContent("01:28:06.20");
		await user.click(button);
		expect(button).toHaveTextContent("45 | 1");
	});
	test("the readout keeps the room of the song's widest position, wherever the playhead is: the row beside it does not wrap at bar 10", async () => {
		const user = userEvent.setup();
		// 256.7 s at two seconds a bar ends in bar 129.
		const { rerender } = render(Transport, {
			props: { engine: fakeEngine({ position: 0 }), grid, fps: 25 },
		});
		const button = screen.getByRole("button", { name: /Readout format/ });
		expect(button).toHaveTextContent("1 | 1");
		expect(button).toHaveAttribute("data-widest", "000 | 0");
		await rerender({ engine: fakeEngine({ position: 88.25 }), grid, fps: 25 });
		expect(button).toHaveTextContent("45 | 1");
		expect(button).toHaveAttribute("data-widest", "000 | 0");
		// A song end past the last stem is the further position.
		await rerender({ engine: fakeEngine({ position: 0 }), grid, fps: 25, endAt: 2400 });
		expect(button).toHaveAttribute("data-widest", "0000 | 0");
		await user.click(button);
		expect(button).toHaveAttribute("data-widest", "40:00:00.00");
	});
	test("on a grid that follows a chart's timing map the readout counts the cursor's position: a repeat's second pass counts on", () => {
		// Bar 3 is a repeat's second pass of bar 1: 4 s in at two seconds a bar.
		const chart = "|: C | G :|";
		const timed = songGrid(
			[],
			0,
			{
				format: "barmark-timing",
				version: 1,
				chart: { bars: 4, hash: chartHash(chart) },
				source: "detected",
				bars: [0, 2, 4, 6].map((start, i) => ({ bar: i + 1, start })),
				end: 8,
			},
			true,
			chart,
		);
		render(Transport, {
			props: { engine: fakeEngine({ position: 4.2 }), grid: timed, fps: 25 },
		});
		expect(screen.getByRole("button", { name: /Readout format/ })).toHaveTextContent("3 | 1");
	});
	test("Escape lets go of the selection, from a focused row's timeline too, and does nothing with none", async () => {
		const user = userEvent.setup();
		const setLoop = vi.fn();
		const { unmount } = render(Transport, {
			props: { engine: fakeEngine({ loop: { start: 10, end: 20 }, setLoop }) },
		});
		// A row's timeline, as the stem rows' are: a focusable slider outside the transport.
		const lane = document.createElement("div");
		lane.tabIndex = 0;
		lane.setAttribute("role", "slider");
		document.body.append(lane);
		lane.focus();
		await user.keyboard("{Escape}");
		expect(setLoop).toHaveBeenCalledExactlyOnceWith(null);
		unmount();
		render(Transport, { props: { engine: fakeEngine({ loop: null, setLoop }) } });
		await user.keyboard("{Escape}");
		expect(setLoop).toHaveBeenCalledTimes(1);
		lane.remove();
	});
	test("without a grid the readout stays on timecode", async () => {
		const user = userEvent.setup();
		render(Transport, { props: { engine: fakeEngine({ position: 10 }), fps: 25 } });
		const readout = screen.getByRole("button", { name: /Readout format/ });
		expect(readout).toHaveTextContent("00:10:00.00");
		await user.click(readout);
		expect(readout).toHaveTextContent("00:10:00.00");
	});
	test("Go to beginning seeks to 0 and Play toggles", async () => {
		const user = userEvent.setup();
		const seek = vi.fn();
		const toggle = vi.fn();
		render(Transport, { props: { engine: fakeEngine({ seek, toggle }) } });
		await user.click(screen.getByRole("button", { name: "Go to beginning" }));
		expect(seek).toHaveBeenCalledWith(0);
		await user.click(screen.getByRole("button", { name: "Play" }));
		expect(toggle).toHaveBeenCalled();
	});
	test("a listener reads the key, the tempo and the time signature as text", () => {
		const changes = [
			{ kind: "tempo" as const, start: 0, value: "120" },
			{ kind: "meter" as const, start: 0, value: "4/4" },
			{ kind: "key" as const, start: 0, value: "E" },
		];
		render(Transport, { props: { engine: fakeEngine({ position: 0 }), changes } });
		expect(screen.getByText("120 bpm")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /^Tempo:/ })).toBeNull();
	});
	test("for who may edit the song, each of the three is a button onto its changes; one the song lacks offers to set it", async () => {
		const { SongChanges } = await import("#lib/state/songChanges.svelte.js");
		const changes = [
			{ kind: "tempo" as const, start: 0, value: "120" },
			{ kind: "meter" as const, start: 0, value: "4/4" },
		];
		const editor = new SongChanges({
			song: () => ({ id: "song1", changes }),
			posCtx: () => ({ fps: 25, grid: null }),
			onsaved: async () => {},
		});
		render(Transport, { props: { engine: fakeEngine({ position: 0 }), changes, editor } });
		expect(screen.getByRole("button", { name: /^Tempo: 120 bpm\./ })).toHaveTextContent("120 bpm");
		expect(screen.getByRole("button", { name: /^Time signature: 4\/4\./ })).toHaveTextContent(
			"4/4",
		);
		expect(screen.getByRole("button", { name: /^Key: not set\./ })).toHaveTextContent("Set key");
	});
});
