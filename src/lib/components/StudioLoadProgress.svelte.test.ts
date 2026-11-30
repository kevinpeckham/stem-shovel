import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vite-plus/test";
import StudioLoadProgress from "./StudioLoadProgress.svelte";

describe("StudioLoadProgress", () => {
	test("nothing to load: nothing on the screen", () => {
		const { container } = render(StudioLoadProgress, { remaining: 0, total: 0 });
		expect(container.textContent?.trim()).toBe("");
		expect(screen.queryByRole("progressbar")).toBeNull();
	});

	test("while a song's audio comes in: how many are ready out of the total, as a bar", () => {
		render(StudioLoadProgress, { remaining: 5, total: 8 });
		expect(screen.getByText("Loading audio")).toBeInTheDocument();
		expect(screen.getByText("3 of 8 ready")).toBeInTheDocument();
		const bar = screen.getByRole("progressbar", { name: "Audio loaded" });
		expect(bar).toHaveAttribute("aria-valuenow", "3");
		expect(bar).toHaveAttribute("aria-valuemax", "8");
		expect((bar.firstElementChild as HTMLElement).style.width).toBe("37.5%");
	});

	test("Play pressed meanwhile: says it starts by itself, as a status", () => {
		render(StudioLoadProgress, { remaining: 2, total: 8, waiting: true });
		expect(screen.getByRole("status")).toHaveTextContent(
			"Play starts when the rest is in. Press Play again to call it off.",
		);
	});

	test("a song's stems being brought into Dawn, before any of them is here: a bar with no count, naming the song", () => {
		render(StudioLoadProgress, { remaining: 0, total: 0, importing: "Mop Heart" });
		expect(screen.getByRole("status")).toHaveTextContent("Loading the stems of Mop Heart…");
		const bar = screen.getByRole("progressbar", { name: "Loading the stems" });
		expect(bar).not.toHaveAttribute("aria-valuenow");
	});

	test("more still to come than the total knew of (a count from an older load): the bar never runs past full", () => {
		render(StudioLoadProgress, { remaining: 3, total: 2 });
		expect(screen.getByText("0 of 3 ready")).toBeInTheDocument();
		expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "3");
	});
});
