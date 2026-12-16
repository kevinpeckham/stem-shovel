import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

const notify = vi.hoisted(() => vi.fn());
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify }));
const { orNotify } = await import("./orNotify");

const settle = () => new Promise((done) => setTimeout(done, 5));

beforeEach(() => {
	notify.mockReset();
});

describe("orNotify", () => {
	test("work that fails becomes an error notification with the error's own words", async () => {
		orNotify(Promise.reject(new Error("The audio could not start. Try again.")));
		await settle();
		expect(notify.mock.calls).toEqual([
			["The audio could not start. Try again.", { kind: "error" }],
		]);
	});

	test("work that succeeds says nothing", async () => {
		orNotify(Promise.resolve(true));
		await settle();
		expect(notify).not.toHaveBeenCalled();
	});

	test("no rejection escapes", async () => {
		const escaped: unknown[] = [];
		const onRejection = (reason: unknown) => escaped.push(reason);
		process.on("unhandledRejection", onRejection);
		try {
			orNotify(Promise.reject(new Error("refused")));
			await new Promise((done) => setTimeout(done, 20));
			expect(escaped).toEqual([]);
		} finally {
			process.off("unhandledRejection", onRejection);
		}
	});
});
