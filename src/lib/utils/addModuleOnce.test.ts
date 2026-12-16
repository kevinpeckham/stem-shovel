import { describe, expect, test } from "vite-plus/test";
import { addModuleOnce } from "./addModuleOnce";

/** A context whose worklet loads are the test's to settle. */
function fakeContext() {
	const loads: { url: string; resolve: () => void; reject: (e: unknown) => void }[] = [];
	const ctx = {
		audioWorklet: {
			addModule: (url: string) =>
				new Promise<void>((resolve, reject) => loads.push({ url, resolve, reject })),
		},
	} as unknown as BaseAudioContext;
	return { ctx, loads };
}

describe("addModuleOnce", () => {
	test("a second call while the first loads waits on the same load", async () => {
		const { ctx, loads } = fakeContext();
		const memo = new WeakMap<BaseAudioContext, Promise<void>>();
		const first = addModuleOnce(memo, ctx, "/worklets/a.js");
		const second = addModuleOnce(memo, ctx, "/worklets/a.js");
		expect(loads.map((l) => l.url)).toEqual(["/worklets/a.js"]);
		loads[0]!.resolve();
		await Promise.all([first, second]);
	});

	test("a context that has the module is not asked again", async () => {
		const { ctx, loads } = fakeContext();
		const memo = new WeakMap<BaseAudioContext, Promise<void>>();
		const first = addModuleOnce(memo, ctx, "/worklets/a.js");
		loads[0]!.resolve();
		await first;
		await addModuleOnce(memo, ctx, "/worklets/a.js");
		expect(loads).toHaveLength(1);
	});

	test("each context loads its own", () => {
		const one = fakeContext();
		const two = fakeContext();
		const memo = new WeakMap<BaseAudioContext, Promise<void>>();
		void addModuleOnce(memo, one.ctx, "/worklets/a.js");
		void addModuleOnce(memo, two.ctx, "/worklets/a.js");
		expect([one.loads.length, two.loads.length]).toEqual([1, 1]);
	});

	test("a load that fails rejects for those waiting, and the next call tries again", async () => {
		const { ctx, loads } = fakeContext();
		const memo = new WeakMap<BaseAudioContext, Promise<void>>();
		const first = addModuleOnce(memo, ctx, "/worklets/a.js");
		const second = addModuleOnce(memo, ctx, "/worklets/a.js");
		loads[0]!.reject(new Error("refused"));
		await expect(first).rejects.toThrow("refused");
		await expect(second).rejects.toThrow("refused");
		const again = addModuleOnce(memo, ctx, "/worklets/a.js");
		expect(loads).toHaveLength(2);
		loads[1]!.resolve();
		await expect(again).resolves.toBeUndefined();
	});
});
