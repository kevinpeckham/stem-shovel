// Lab load measurements of the routes the machine-backed tuner touches, for a before/after
// comparison (docs/machines.md, "On production, before and after"). Headless Chromium on this
// machine against a stage, a fresh browser context (cold cache) for every run: a cold visit left
// to settle (timings, layout shift, script bytes on the wire), a press of the tuner's On at the
// first moment it works and on a settled page, and the script time of five seconds' listening.
// Two profiles: "desktop" as the machine is, and "phone" throttled as Lighthouse's mobile run.
//
//   bun run perf:routes <label>                        writes .screenshots/perf/<label>.json
//   bun run perf:routes --compare <before> <after>     prints the two labels' medians side by side
//
// A press is measured three ways: "early" (the first moment the button works), "settled" (the
// page left alone, then pressed) and "inview" (the tuner scrolled into view, three seconds as a
// person takes to aim, then pressed). `pressToAck` is the click to the button answering at all
// (disabled, reading "Starting…", or on); `pressToOn` the click to the tuner listening.
//
// PERF_BASE (default production), PERF_RUNS (default 5; a throttled measure runs at most 3),
// PERF_ROUTES (a comma list, to measure only some of the pages),
// PERF_SONG (a public song page's path, to include one), PERF_PROFILES (default
// "desktop,phone"). The smoke-test header passes the firewall; analytics beacons and Sentry
// envelopes are dropped, so the runs leave nothing in the field data. The browser's HTTP cache
// is on, as a visitor's is (runs made before 2026-12-04 had it off: see `steer`).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const median = (xs) => {
	const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
	return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN;
};
const round = (x, d = 0) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);

if (process.argv[2] === "--compare") {
	const [before, after] = process.argv
		.slice(3, 5)
		.map((l) => JSON.parse(readFileSync(`.screenshots/perf/${l}.json`, "utf8")));
	console.log(
		`before: ${before.version} (${before.at})   after: ${after.version} (${after.at})   medians of ${before.runs} and ${after.runs} runs`,
	);
	for (const section of ["loads", "presses", "listening"]) {
		for (const key of Object.keys(before[section] ?? {})) {
			const b = before[section][key];
			const a = after[section]?.[key];
			if (!a) continue;
			const cells = Object.keys(b)
				.filter((m) => m !== "samples")
				.map((m) => `${m} ${b[m]}→${a[m]}`);
			console.log(`${section} ${key}: ${cells.join("  ")}`);
		}
	}
	process.exit(0);
}

const label = process.argv[2] ?? "run";
const base = process.env.PERF_BASE ?? "https://www.stemshovel.com";
const runs = Number(process.env.PERF_RUNS ?? 5);
const token = process.env.SMOKETEST_TOKEN ?? "";
const song = process.env.PERF_SONG;
const only = process.env.PERF_ROUTES?.split(",");
const routes = [
	"/tuner",
	"/",
	"/practice-amp",
	"/looper",
	"/idea-recorder",
	"/metronome",
	...(song ? [song] : []),
].filter((path) => !only || only.includes(path));
const nameOf = (path) => (path === song ? "(song page)" : path);
/** Lighthouse's mobile throttling: 1.6 Mbps down, 750 kbps up, 150 ms round trip, a CPU four times slower. */
const PROFILES = {
	desktop: { viewport: { width: 1280, height: 900 } },
	phone: {
		viewport: { width: 390, height: 844 },
		cpu: 4,
		down: (1.6e6 / 8) * 0.9,
		up: (750e3 / 8) * 0.9,
		latency: 150,
	},
};
const profiles = (process.env.PERF_PROFILES ?? "desktop,phone").split(",");
const POWER = '[aria-label="Tuner"].min-h-380px button[aria-pressed]';
/**
 * The control whose hydration says the page can be used: the tuner's button, or on the home page
 * (where the tuner is mounted only as it nears the screen, since v0.292.0) the song player's Play.
 */
const USABLE = `.marketing-demo-container button[aria-label="Play"], ${POWER}`;

const browser = await chromium.launch({
	args: [
		"--no-sandbox",
		"--disable-dev-shm-usage",
		"--use-fake-ui-for-media-stream",
		"--use-fake-device-for-media-stream",
	],
});

/** A POST to Vercel's analytics on the stage itself (its per-project path, or /_vercel/). */
const isAnalyticsPost = (request) =>
	request.method === "POST" &&
	request.url.startsWith(base) &&
	/^\/([0-9a-f]{16}|_vercel)\//.test(new URL(request.url).pathname);

/** An analytics beacon or a Sentry envelope: dropped, so a run leaves nothing in the field data. */
const isBeacon = (paused) =>
	paused.resourceType === "Ping" ||
	new URL(paused.request.url).hostname.endsWith("sentry.io") ||
	isAnalyticsPost(paused.request);

/**
 * The firewall's header on the stage's own requests, and the beacons dropped, through CDP's
 * Fetch domain for those two origins only. Not `page.route`: Playwright switches the browser's
 * HTTP cache off while a route is set, and a page that asks for one file twice (the home page's
 * two demos share their stems) then downloads it twice, where a visitor's browser shares the
 * one download (FINDINGS.md, 2026-12-04).
 */
async function steer(cdp) {
	await cdp.send("Fetch.enable", {
		patterns: [{ urlPattern: `${base}/*` }, { urlPattern: "*sentry.io/*" }],
	});
	cdp.on("Fetch.requestPaused", (paused) => {
		const { requestId, request } = paused;
		const answer = isBeacon(paused)
			? cdp.send("Fetch.failRequest", { requestId, errorReason: "Aborted" })
			: cdp.send("Fetch.continueRequest", {
					requestId,
					headers: Object.entries({ ...request.headers, "x-smoketest-token": token }).map(
						([name, value]) => ({ name, value }),
					),
				});
		// A page closed meanwhile has no request to answer.
		answer.catch(() => {});
	});
}

async function open(profileName) {
	const profile = PROFILES[profileName];
	const ctx = await browser.newContext({ viewport: profile.viewport });
	const page = await ctx.newPage();
	const cdp = await ctx.newCDPSession(page);
	await cdp.send("Network.enable");
	await cdp.send("Performance.enable");
	if (profile.cpu) {
		await cdp.send("Network.emulateNetworkConditions", {
			offline: false,
			latency: profile.latency,
			downloadThroughput: profile.down,
			uploadThroughput: profile.up,
		});
		await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
	}
	const requests = new Map();
	cdp.on("Network.requestWillBeSent", (e) =>
		requests.set(e.requestId, { url: e.request.url, type: e.type, bytes: 0 }),
	);
	cdp.on("Network.loadingFinished", (e) => {
		const r = requests.get(e.requestId);
		if (r) r.bytes = e.encodedDataLength;
	});
	await steer(cdp);
	await page.addInitScript(
		({ power, usable }) => {
			const perf = (window.__perf = {
				cls: 0,
				lcp: 0,
				fcp: 0,
				blocked: 0,
				hydrated: 0,
				tuner: 0,
				clicked: 0,
				ack: 0,
				on: 0,
			});
			const watch = (type, each) => {
				try {
					new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({
						type,
						buffered: true,
					});
				} catch {
					// not in this browser
				}
			};
			watch("layout-shift", (e) => !e.hadRecentInput && (perf.cls += e.value));
			watch("largest-contentful-paint", (e) => (perf.lcp = e.startTime));
			watch("paint", (e) => e.name === "first-contentful-paint" && (perf.fcp = e.startTime));
			watch("longtask", (e) => (perf.blocked += Math.max(0, e.duration - 50)));
			/** The first time only. */
			const stamp = (key) => {
				if (!perf[key]) perf[key] = performance.now();
			};
			// A control is interactive once Svelte has hydrated it (it then carries Svelte's own symbols).
			const hydrated = (selector) => {
				const element = document.querySelector(selector);
				return element && Object.getOwnPropertySymbols(element).length > 0 ? element : null;
			};
			const usableTick = () => {
				if (hydrated(usable)) stamp("hydrated");
				else requestAnimationFrame(usableTick);
			};
			requestAnimationFrame(usableTick);
			// The tuner's button, whenever it is there: its click and its answers are timed.
			const tick = () => {
				const button = hydrated(power);
				if (button) {
					stamp("tuner");
					button.addEventListener("click", () => stamp("clicked"), { capture: true });
					new MutationObserver(() => {
						if (perf.clicked) stamp("ack");
						if (button.getAttribute("aria-pressed") === "true") stamp("on");
					}).observe(button, { attributes: true });
					return;
				}
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
		},
		{ power: POWER, usable: USABLE },
	);
	return { ctx, page, cdp, requests, throttled: !!profile.cpu };
}

/**
 * Waits for a loaded page to settle. Unthrottled: the network idle, then the idle-loaded scripts.
 * Throttled: a fixed wait, since the home and song pages go on fetching audio for minutes at 1.6 Mbps.
 */
async function settle(page, throttled) {
	if (throttled) return page.waitForTimeout(8000);
	await page.waitForLoadState("networkidle", { timeout: 120000 });
	await page.waitForTimeout(3500);
}

const sum = (rows) => rows.reduce((n, r) => n + r.bytes, 0);
const kB = (bytes) => bytes / 1000;

/** One cold visit, left to settle: the idle-loaded scripts are in. */
async function load(profileName, path) {
	const { ctx, page, requests, throttled } = await open(profileName);
	try {
		await page.goto(base + path, { waitUntil: "load", timeout: 120000 });
		await settle(page, throttled);
		const timing = await page.evaluate(() => {
			const nav = performance.getEntriesByType("navigation")[0];
			return {
				ttfb: nav.responseStart,
				dcl: nav.domContentLoadedEventEnd,
				load: nav.loadEventEnd,
				...window.__perf,
			};
		});
		const all = [...requests.values()].filter((r) => r.bytes > 0);
		const scripts = all.filter((r) => r.type === "Script");
		return {
			ttfb: timing.ttfb,
			fcp: timing.fcp,
			lcp: timing.lcp,
			dcl: timing.dcl,
			load: timing.load,
			hydrated: timing.hydrated || NaN,
			blocked: timing.blocked,
			cls: timing.cls,
			// Bytes are the unthrottled runs' to report: a throttled page is still fetching when it is read.
			...(throttled
				? {}
				: {
						scripts: scripts.length,
						scriptKB: kB(sum(scripts)),
						totalKB: kB(sum(all)),
						requests: all.length,
					}),
		};
	} finally {
		await ctx.close();
	}
}

const arriveSettled = async (page, url, throttled) => {
	await page.goto(url, { waitUntil: "load", timeout: 120000 });
	await settle(page, throttled);
};
/** How each kind of press gets to the page, and what it does before the click. */
const PRESS_KINDS = {
	early: {
		arrive: (page, url) => page.goto(url, { waitUntil: "commit", timeout: 120000 }),
		aim: async () => {},
	},
	settled: { arrive: arriveSettled, aim: async () => {} },
	inview: {
		arrive: arriveSettled,
		aim: async (page) => {
			// The tuner's place first: on the home page the tuner itself is mounted as it nears.
			await page.locator(`[data-lazy="tuner"], ${POWER}`).first().scrollIntoViewIfNeeded();
			await page.waitForFunction(() => window.__perf.tuner > 0, null, { timeout: 120000 });
			await page.locator(POWER).first().scrollIntoViewIfNeeded();
			await page.waitForTimeout(3000);
		},
	},
};

/** A press of On: at the first moment the button works, on a settled page, or after the tuner has been in view three seconds. */
async function press(profileName, path, kind) {
	const { ctx, page, requests, throttled } = await open(profileName);
	try {
		await PRESS_KINDS[kind].arrive(page, base + path, throttled);
		await page.waitForFunction(() => window.__perf?.hydrated > 0, null, {
			timeout: 120000,
			polling: 16,
		});
		const scriptsBefore = [...requests.values()].filter((r) => r.type === "Script").length;
		await PRESS_KINDS[kind].aim(page);
		await page.locator(POWER).first().click({ timeout: 60000 });
		await page.waitForFunction(() => window.__perf.on > 0, null, { timeout: 60000, polling: 16 });
		await page.waitForTimeout(500);
		const t = await page.evaluate(() => window.__perf);
		const fetched = [...requests.values()].filter((r) => r.type === "Script").slice(scriptsBefore);
		return {
			hydrated: t.hydrated,
			pressToAck: (t.ack || t.on) - t.clicked,
			pressToOn: t.on - t.clicked,
			onFromStart: t.on,
			scriptsFetched: fetched.length,
			fetchedKB: kB(sum(fetched)),
		};
	} finally {
		await ctx.close();
	}
}

/** Script and task time over five seconds of listening on /tuner. */
async function listening(profileName) {
	const { ctx, page, cdp, throttled } = await open(profileName);
	try {
		await page.goto(base + "/tuner", { waitUntil: "load", timeout: 120000 });
		await settle(page, throttled);
		await page.locator(POWER).first().click();
		await page.waitForFunction(() => window.__perf.on > 0, null, { timeout: 60000 });
		await page.waitForTimeout(1000);
		const read = async () =>
			Object.fromEntries(
				(await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]),
			);
		const a = await read();
		await page.waitForTimeout(5000);
		const b = await read();
		return {
			scriptMs: (b.ScriptDuration - a.ScriptDuration) * 1000,
			taskMs: (b.TaskDuration - a.TaskDuration) * 1000,
			heapMB: b.JSHeapUsedSize / 1e6,
		};
	} finally {
		await ctx.close();
	}
}

const DIGITS = { cls: 3, scriptKB: 1, totalKB: 1, fetchedKB: 1, heapMB: 1 };
/** One sample, or why there is none. */
const attempt = (one) => one().catch((e) => ({ failed: e.message.split("\n")[0].slice(0, 120) }));

/** The median of each measure over the samples that worked. */
function medians(good) {
	const keys = Object.keys(good[0] ?? {});
	return Object.fromEntries(
		keys.map((key) => [key, round(median(good.map((s) => s[key])), DIGITS[key] ?? 0)]),
	);
}

async function measure(times, one) {
	const samples = [];
	for (let i = 0; i < times; i++) samples.push(await attempt(one));
	const good = samples.filter((s) => !s.failed);
	const failed = samples.length - good.length;
	return { ...medians(good), ...(failed ? { failed } : {}), samples };
}

const result = {
	label,
	base,
	at: new Date().toISOString(),
	runs,
	version: null,
	loads: {},
	presses: {},
	listening: {},
};
{
	const { ctx, page } = await open("desktop");
	await page.goto(base + "/tuner", { waitUntil: "load" });
	result.version = await page.evaluate(() =>
		[...document.body.innerText.matchAll(/v0\.\d+\.\d+/g)]
			.map((m) => m[0])
			.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
			.pop(),
	);
	await ctx.close();
}
const show = (section, key) => {
	const { samples: _samples, ...row } = result[section][key];
	console.log(`${section} ${key}: ${JSON.stringify(row)}`);
};
for (const profile of profiles) {
	// The throttled runs are slow: three of each.
	const times = PROFILES[profile].cpu ? Math.min(runs, 3) : runs;
	for (const path of routes) {
		const key = `${profile} ${nameOf(path)}`;
		result.loads[key] = await measure(times, () => load(profile, path));
		show("loads", key);
	}
	for (const path of ["/tuner", "/"].filter((p) => routes.includes(p))) {
		// On the home page the tuner is not there until it is scrolled to: only the press in view applies.
		for (const kind of path === "/" ? ["inview"] : Object.keys(PRESS_KINDS)) {
			const key = `${profile} ${path} ${kind}`;
			result.presses[key] = await measure(times, () => press(profile, path, kind));
			show("presses", key);
		}
	}
	result.listening[profile] = await measure(Math.min(runs, 3), () => listening(profile));
	show("listening", profile);
}
mkdirSync(".screenshots/perf", { recursive: true });
writeFileSync(`.screenshots/perf/${label}.json`, JSON.stringify(result, null, "\t"));
console.log(`wrote .screenshots/perf/${label}.json (${result.version})`);
await browser.close();
