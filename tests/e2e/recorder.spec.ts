import { expect, open, test } from "./fixtures";

/**
 * The Idea Recorder (docs/demo-recording.md) with the fake microphone: a
 * take records, lists under its idea, uploads and takes a star; then every
 * idea the bot has is deleted through the device's menu, so nothing is left
 * behind.
 */
test("records a take that lists, uploads and is starred, then deletes the bot's ideas", async ({
	page,
	errors,
}) => {
	await open(page, "/idea-recorder", "__inputs");
	const device = page.getByRole("dialog", { name: "Lark" });
	const list = page.getByRole("dialog", { name: "Recordings" });
	await device.getByRole("button", { name: "Record", exact: true }).click();
	await expect(device.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
	await page.waitForTimeout(3000);
	await device.getByRole("button", { name: "Stop", exact: true }).click();
	// The take lists the moment Stop is pressed, then its upload lands.
	await expect(list.getByText(/Take 1/).first()).toBeVisible();
	await expect(list.getByText(/Saving…|Waiting…/)).toHaveCount(0, { timeout: 60_000 });
	// The take's star (docs/demo-recording.md, "Favorite takes"): pressed at a click, kept through a reload, and off again.
	const star = list.getByRole("button", { name: /^Favorite: Take 1/ }).first();
	await expect(star).toHaveAttribute("aria-pressed", "false");
	await star.click();
	await expect(star).toHaveAttribute("aria-pressed", "true");
	await expect(list.getByRole("img", { name: "Has a favorite take" })).toBeVisible();
	await open(page, "/idea-recorder", "__inputs");
	const kept = list.locator("details").first();
	if ((await kept.getAttribute("open")) === null) await kept.locator("summary").click();
	await expect(star).toHaveAttribute("aria-pressed", "true");
	await star.click();
	await expect(star).toHaveAttribute("aria-pressed", "false");
	await expect(list.getByRole("img", { name: "Has a favorite take" })).toHaveCount(0);
	// Every idea in the list: load its first take, then Delete Idea from the device's menu.
	// One handler for the whole loop: a `once` per pass piles up when a pass raises no dialog (an
	// idea another spec left, whose take had not loaded), and two handlers on the next dialog
	// throw "already handled" (seen in a whole-suite run, 2026-12-04).
	const accept = (dialog: { accept: () => Promise<void> }) => void dialog.accept().catch(() => {});
	page.on("dialog", accept);
	for (let i = 0; i < 10 && (await list.locator("details").count()); i++) {
		const idea = list.locator("details").first();
		// A present boolean attribute reads as "", so the test is against null.
		if ((await idea.getAttribute("open")) === null) await idea.locator("summary").click();
		await idea.locator("li button").first().click();
		await device.getByRole("button", { name: "More actions" }).click();
		await page.getByRole("button", { name: "Delete Idea" }).click();
		await page.waitForTimeout(1500);
	}
	page.off("dialog", accept);
	expect(await list.locator("details").count()).toBe(0);
	expect(errors).toEqual([]);
});
