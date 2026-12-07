import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { BarNumbersChoice } from "./barNumbers.svelte.js";

const KEY = "stemshovel.song.bar-numbers";
/** A menu item as the tests read it (the component type does not reach the type-aware linter). */
type Item = { id?: unknown; label?: unknown; iconClass?: unknown; action?: unknown };

/** A localStorage stand-in, so the remembered choice can be read back. */
function stubStorage(initial: Record<string, string> = {}) {
	const store = new Map<string, string>(Object.entries(initial));
	vi.stubGlobal("localStorage", {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
	});
	return store;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("BarNumbersChoice", () => {
	test("starts on played numbers, the count the player beside the chart keeps (Kevin, 2026-12-07)", () => {
		const c = new BarNumbersChoice();
		expect(c.mode).toBe("played");
		expect(c.option).toBe("played");
		expect(c.short).toBe("Played");
	});

	test("set counts bars as written and remembers the choice", () => {
		const store = stubStorage();
		const c = new BarNumbersChoice();
		c.set("written");
		expect(c.mode).toBe("written");
		expect(c.option).toBeNull();
		expect(c.short).toBe("Written");
		expect(store.get(KEY)).toBe("written");
		c.set("played");
		expect(c.option).toBe("played");
		expect(store.get(KEY)).toBe("played");
	});

	test("set still applies when storage throws (private mode)", () => {
		vi.stubGlobal("localStorage", {
			getItem: () => {
				throw new Error("denied");
			},
			setItem: () => {
				throw new Error("denied");
			},
		});
		const c = new BarNumbersChoice();
		c.set("written");
		expect(c.mode).toBe("written");
		expect(() => c.load()).not.toThrow();
		expect(c.mode).toBe("written");
	});

	test("load restores a stored choice and ignores anything else", () => {
		stubStorage({ [KEY]: "written" });
		const c = new BarNumbersChoice();
		c.load();
		expect(c.mode).toBe("written");
		stubStorage({ [KEY]: "sung" });
		const other = new BarNumbersChoice();
		other.load();
		expect(other.mode).toBe("played");
	});

	test("items check the current mode, and an item's action sets it", () => {
		const store = stubStorage();
		const c = new BarNumbersChoice();
		expect(c.items.map((i: Item) => i.id)).toEqual(["written", "played"]);
		expect(c.items.map((i: Item) => i.label)).toEqual(["As written", "As played"]);
		expect(c.items.map((i: Item) => i.iconClass)).toEqual(["i-ph-check invisible", "i-ph-check"]);
		const written = c.items.find((i: Item) => i.id === "written") as Item;
		(written.action as () => void)();
		expect(c.mode).toBe("written");
		expect(store.get(KEY)).toBe("written");
		expect(c.items.map((i: Item) => i.iconClass)).toEqual(["i-ph-check", "i-ph-check invisible"]);
	});
});
