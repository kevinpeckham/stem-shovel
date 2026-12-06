import { expect, open, test } from "./fixtures";

/**
 * The stem player on the bot's test song (docs/stem-engine.md): the stems
 * decode, play moves the position, mute and solo toggle, Home rewinds.
 * Nothing here is saved: mute, solo and the faders stay in the browser.
 */
const SONG = process.env.E2E_SONG ?? "/mmkk/projects/badverbs/eat-all-the-clocks";

test("decodes the stems, plays, mutes and solos", async ({ page, errors }) => {
	await open(page, SONG);
	// The player remembers the bot's last tab (Demos, Mixes); the stems are what this test plays.
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	if (await stemsTab.count()) await stemsTab.click();
	const rows = page.locator("[data-stem-row]");
	test.skip((await rows.count()) === 0, `${SONG} has no stems on this server`);
	const play = page.getByRole("button", { name: "Play", exact: true });
	await expect(play).toBeEnabled({ timeout: 60_000 });
	await play.click();
	await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
	await page.waitForTimeout(1500);
	const position = () =>
		page
			.getByRole("button", { name: /Readout format/ })
			.first()
			.textContent();
	const before = await position();
	await page.waitForTimeout(1000);
	expect(await position()).not.toBe(before);
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	// Mute and solo on the first row.
	const first = rows.first();
	const mute = first.getByRole("button", { name: /^Mute / });
	const solo = first.getByRole("button", { name: /^Solo / });
	await mute.click();
	await expect(mute).toHaveAttribute("aria-pressed", "true");
	await mute.click();
	await expect(mute).toHaveAttribute("aria-pressed", "false");
	await solo.click();
	await expect(solo).toHaveAttribute("aria-pressed", "true");
	await solo.click();
	await page.keyboard.press("Home");
	await expect(page.getByRole("button", { name: /Readout format/ }).first()).toHaveText(
		/^0?0:00|^1 \| 1/,
	);
	expect(errors).toEqual([]);
});

/**
 * Dragging a row by its grip (docs/stem-engine.md): the row follows the
 * pointer, and when it is let go the drag ends and the order is saved. A
 * row dragged down is itself moved in the page as the rows trade places,
 * which takes the pointer's capture from its grip: the drag must not
 * depend on it. The row is dragged back afterwards, so the song's order
 * is left as it was found.
 */
test("a row dragged down by its grip ends its drag and saves the order", async ({
	page,
	errors,
}) => {
	await open(page, SONG);
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	if (await stemsTab.count()) await stemsTab.click();
	const rows = page.locator("[data-stem-row]");
	test.skip((await rows.count()) < 2, `${SONG} has fewer than two stems on this server`);
	const order = () =>
		rows.evaluateAll((els) => els.map((el) => el.getAttribute("data-stem-row") ?? ""));
	/** Presses the grip of the row at `from`, carries it past the middle of the row at `to` and lets go. */
	const drag = async (from: number, to: number) => {
		const grip = rows.nth(from).getByRole("button", { name: /^Move / });
		await grip.scrollIntoViewIfNeeded();
		const start = (await grip.boundingBox())!;
		const target = (await rows.nth(to).boundingBox())!;
		const x = start.x + start.width / 2;
		const y0 = start.y + start.height / 2;
		const y1 = target.y + target.height / 2 + (to > from ? 6 : -6);
		const saved = page.waitForResponse((r) => r.url().includes("reorderStems"), {
			timeout: 15_000,
		});
		await page.mouse.move(x, y0);
		await page.mouse.down();
		for (let i = 1; i <= 10; i++) await page.mouse.move(x, y0 + ((y1 - y0) * i) / 10);
		await page.mouse.up();
		expect((await saved).ok()).toBe(true);
	};
	const before = await order();
	await drag(0, 1);
	await expect(page.locator("[data-stem-row].opacity-50")).toHaveCount(0);
	expect(await order()).toEqual([before[1], before[0], ...before.slice(2)]);
	await drag(1, 0);
	await expect(page.locator("[data-stem-row].opacity-50")).toHaveCount(0);
	expect(await order()).toEqual(before);
	expect(errors).toEqual([]);
});

/**
 * The transport floats (docs/stem-engine.md): on the song page, from md
 * up, it stays at the top of the window while the stems under it scroll
 * past, so Play is in reach from the last row of a long song.
 */
test("the transport stays in view while the stems scroll under it", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 520 });
	await open(page, SONG);
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	if (await stemsTab.count()) await stemsTab.click();
	const rows = page.locator("[data-stem-row]");
	test.skip(
		(await rows.count()) < 4,
		`${SONG} has too few stems here to scroll the transport away`,
	);
	const play = page.getByRole("button", { name: "Play", exact: true });
	await expect(play).toBeInViewport();
	await rows.last().scrollIntoViewIfNeeded();
	await page.mouse.wheel(0, 200);
	await expect(rows.first()).not.toBeInViewport();
	await expect(play).toBeInViewport();
	// It floats above the rows, not among them: the row under it does not take its clicks.
	const box = (await play.boundingBox())!;
	const onTop = await page.evaluate(
		([x, y]) => !!document.elementFromPoint(x!, y!)?.closest("[data-transport]"),
		[box.x + box.width / 2, box.y + box.height / 2],
	);
	expect(onTop).toBe(true);
});
