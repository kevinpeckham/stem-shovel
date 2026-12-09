import { fakeEngine } from "../../../tests/helpers/fakeEngine";
import { barGrid } from "#lib/audio/measures.js";
import { readout } from "#lib/audio/readout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import MiniTransport from "./MiniTransport.svelte";

const grid = barGrid(
	[
		{ kind: "tempo", start: 0, value: "120" },
		{ kind: "meter", start: 0, value: "4/4" },
	],
	0,
);

describe("MiniTransport", () => {
	beforeEach(() => {
		readout.mode = null;
		localStorage.clear();
	});
	test("Play, Loop and Go to beginning drive the engine", async () => {
		const user = userEvent.setup();
		// Spies of the test's own: read off the engine they would be unbound methods.
		const [toggle, toggleLooping, seek] = [vi.fn(), vi.fn(), vi.fn()];
		const engine = fakeEngine({ position: 88.25, toggle, toggleLooping, seek });
		render(MiniTransport, { props: { engine, grid, fps: 25 } });
		await user.click(screen.getByRole("button", { name: "Play" }));
		expect(toggle).toHaveBeenCalledOnce();
		await user.click(screen.getByRole("button", { name: "Loop" }));
		expect(toggleLooping).toHaveBeenCalledOnce();
		await user.click(screen.getByRole("button", { name: "Go to beginning" }));
		expect(seek).toHaveBeenCalledWith(0);
	});
	test("shows Pause while playing, Loop pressed while looping, and the position as the transport reads it", () => {
		render(MiniTransport, {
			props: {
				engine: fakeEngine({ position: 88.25, playing: true, looping: true }),
				grid,
				fps: 25,
			},
		});
		expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Loop" })).toHaveAttribute("aria-pressed", "true");
		expect(screen.getByRole("group", { name: "Transport" })).toHaveTextContent("45 | 1");
	});
	test("without a grid the position is timecode", () => {
		render(MiniTransport, { props: { engine: fakeEngine({ position: 10 }), fps: 25 } });
		expect(screen.getByRole("group", { name: "Transport" })).toHaveTextContent("00:10:00.00");
	});
	test("its buttons wait for the song as the transport's do", () => {
		render(MiniTransport, { props: { engine: fakeEngine({ status: "loading" }), grid, fps: 25 } });
		expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Loop" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Go to beginning" })).toBeDisabled();
	});
});
