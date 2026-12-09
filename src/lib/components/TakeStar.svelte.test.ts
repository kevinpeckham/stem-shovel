import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vite-plus/test";
import TakeStar from "./TakeStar.svelte";

describe("TakeStar", () => {
	test("a take that is no favorite: an unpressed star that asks for the mark", async () => {
		const user = userEvent.setup();
		const onchange = vi.fn();
		render(TakeStar, { props: { favorite: false, label: "Take 2 · Chorus", onchange } });
		const star = screen.getByRole("button", { name: "Favorite: Take 2 · Chorus" });
		expect(star).toHaveAttribute("aria-pressed", "false");
		expect(star).toHaveAttribute("title", "Mark as a favorite");
		await user.click(star);
		expect(onchange).toHaveBeenCalledExactlyOnceWith(true);
	});
	test("a favorite: a pressed, filled star that takes the mark off", async () => {
		const user = userEvent.setup();
		const onchange = vi.fn();
		render(TakeStar, { props: { favorite: true, label: "Take 1", onchange } });
		const star = screen.getByRole("button", { name: "Favorite: Take 1" });
		expect(star).toHaveAttribute("aria-pressed", "true");
		expect(star).toHaveAttribute("title", "A favorite: click to take the star off");
		expect(star.querySelector(".i-ph-star-fill")).not.toBeNull();
		await user.click(star);
		expect(onchange).toHaveBeenCalledExactlyOnceWith(false);
	});
	test("waits while a change is being saved", async () => {
		const user = userEvent.setup();
		const onchange = vi.fn();
		render(TakeStar, { props: { favorite: false, label: "Take 1", onchange, disabled: true } });
		await user.click(screen.getByRole("button", { name: "Favorite: Take 1" }));
		expect(onchange).not.toHaveBeenCalled();
	});
});
