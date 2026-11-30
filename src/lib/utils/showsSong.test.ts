import { describe, expect, test } from "vite-plus/test";
import { showsSong } from "./showsSong";

describe("showsSong", () => {
	const target = { id: "song1", arrangementId: null };
	test("the same song and arrangement is shown", () => {
		expect(showsSong(() => ({ id: "song1", arrangementId: null }), target)).toBe(true);
		// Main, said by leaving the arrangement out.
		expect(showsSong(() => ({ id: "song1" }), target)).toBe(true);
		expect(
			showsSong(() => ({ id: "song1", arrangementId: "arr1" }), {
				id: "song1",
				arrangementId: "arr1",
			}),
		).toBe(true);
	});
	test("another song, or another arrangement of it, is not", () => {
		expect(showsSong(() => ({ id: "song2" }), target)).toBe(false);
		expect(showsSong(() => ({ id: "song1", arrangementId: "arr1" }), target)).toBe(false);
	});
	test("a page that is no song's is not: its data holds none, and a prop read from it throws", () => {
		expect(showsSong(() => undefined, target)).toBe(false);
		expect(
			showsSong(() => {
				throw new TypeError("Cannot read properties of undefined (reading 'id')");
			}, target),
		).toBe(false);
	});
});
