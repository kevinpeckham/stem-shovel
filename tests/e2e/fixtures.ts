import { test as base, expect, type Page } from "@playwright/test";

/**
 * The browser tests' fixtures: a page signed in as the Screenshot Bot
 * (the `preview_token` cookie from `PREVIEW_AUTH_TOKEN`; the suite skips
 * without it), collecting page errors so a spec can assert none happened.
 * The engines are reached through the dev server's `window.__*` hooks
 * (`__studio`, `__looper`, `__drums`, `__piano`, `__metronome`, `__inputs`),
 * which exist on the dev build only.
 */
export interface BotPage {
	page: Page;
	errors: string[];
}

export const test = base.extend<BotPage>({
	// Playwright insists on the destructuring pattern here, used or not.
	// oxlint-disable-next-line no-empty-pattern
	errors: async ({}, use) => {
		await use([]);
	},
	page: async ({ page, context, baseURL, errors }, use) => {
		const token = process.env.PREVIEW_AUTH_TOKEN;
		test.skip(!token, "PREVIEW_AUTH_TOKEN is not set: run through varlock on the dev VM");
		await context.addCookies([{ name: "preview_token", value: token!, url: baseURL! }]);
		page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
		await use(page);
	},
});

export { expect };

/** A hook on the dev server's window, typed loosely: the engines are runes classes the test only pokes. */
export type Hooked = Window & Record<`__${string}`, any>;

/**
 * The engine's state read through a hook, in one round trip: `fn` runs in
 * the page, handed `[window, arg]` (the window as a handle, since the CSP
 * forbids evaluating a string; `arg` because a closure over a test variable
 * does not travel).
 */
export async function hooked<T, A = undefined>(
	page: Page,
	fn: (pair: [Hooked, A]) => T,
	arg?: A,
): Promise<T> {
	const w = await page.evaluateHandle(() => window);
	try {
		return (await page.evaluate(fn as (pair: [Window, A]) => T, [w, arg] as never)) as T;
	} finally {
		await w.dispose();
	}
}

/**
 * Navigates and waits for the page to hydrate: the network quiet and, when
 * named, the engine's dev hook on the window. A click on a server-rendered
 * button before hydration does nothing, which is the usual flaky failure.
 */
export async function open(page: Page, path: string, hook?: `__${string}`): Promise<void> {
	await page.goto(path, { waitUntil: "networkidle" });
	if (hook) await page.waitForFunction((h) => !!(window as unknown as Hooked)[h], hook);
}

/** Polls until `fn`, run in the page with `[window, arg]`, is true; fails after `ms`. */
export async function until<A = undefined>(
	page: Page,
	fn: (pair: [Hooked, A]) => boolean,
	opts: { arg?: A; ms?: number } = {},
): Promise<void> {
	const w = await page.evaluateHandle(() => window);
	try {
		await page.waitForFunction(fn as (pair: [Window, A]) => boolean, [w, opts.arg] as never, {
			timeout: opts.ms ?? 15_000,
		});
	} finally {
		await w.dispose();
	}
}

/**
 * The Dawn page's own file input ("Import audio, MIDI or a project…"), the one that takes
 * several files. Since "Sections from a chart" the page has a second file input (the chart's),
 * so `input[type=file]` alone names two and Playwright refuses to choose.
 */
export const IMPORT_INPUT = "input[type=file][multiple]";

/** Deletes every Studio song the bot has, through the app, so a spec leaves nothing behind. */
/**
 * New song on the Dawn device, and the device holding it: a song may be
 * open already (the home demo stays through a cleanup), so the title must
 * change, not merely be set, and the engine must hold the empty song.
 */
export async function newStudioSong(page: Page): Promise<void> {
	const before = await page.getByLabel("Song title").inputValue();
	await page.getByRole("button", { name: "New song" }).click();
	await expect(page.getByLabel("Song title")).not.toHaveValue(before);
	await expect(page.getByLabel("Song title")).not.toHaveValue("");
	await until(page, ([w]) => w.__studio.arrangement.clips.length === 0);
	await until(page, ([w]) => w.__studio.arrangement.tracks.length > 0);
}

export async function deleteStudioSongs(page: Page): Promise<void> {
	// The home page's Dawn demo, when it is the bot's, stays (its row carries data-home-demo and no Delete).
	const rows = page.locator("section[aria-label=Recordings] li:not([data-home-demo]) > details");
	for (let i = 0; i < 12; i++) {
		const n = await rows.count();
		if (!n) return;
		await page.getByRole("button", { name: "Song actions", exact: true }).click();
		// The device's menu deletes the open song; the rows' own menus hold a hidden copy each, so only a visible one counts.
		const del = page.getByRole("button", { name: "Delete song" }).filter({ visible: true });
		if (!(await del.count())) {
			// No song open (the one before was just deleted): open the first listed and try again.
			await page.keyboard.press("Escape");
			await rows.first().locator("summary button").first().click();
			await page.waitForTimeout(400);
			continue;
		}
		page.once("dialog", (d) => d.accept());
		await del.first().click();
		await expect(rows).toHaveCount(n - 1, { timeout: 15_000 });
	}
}
