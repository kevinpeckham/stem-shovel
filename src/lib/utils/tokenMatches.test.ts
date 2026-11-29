import { describe, expect, test } from "vite-plus/test";
import { tokenMatches } from "./tokenMatches";

const TOKEN = "t".repeat(40);

describe("tokenMatches", () => {
	test("the exact configured token matches", () => {
		expect(tokenMatches(TOKEN, TOKEN)).toBe(true);
	});
	test("a different token, or one of another length, does not", () => {
		expect(tokenMatches(`${"t".repeat(39)}u`, TOKEN)).toBe(false);
		expect(tokenMatches(TOKEN.slice(1), TOKEN)).toBe(false);
		expect(tokenMatches(`${TOKEN}t`, TOKEN)).toBe(false);
	});
	test("no token given never matches", () => {
		expect(tokenMatches(null, TOKEN)).toBe(false);
		expect(tokenMatches(undefined, TOKEN)).toBe(false);
		expect(tokenMatches("", TOKEN)).toBe(false);
	});
	test("fails closed: an unset, empty or short configured token disables the check", () => {
		expect(tokenMatches("", "")).toBe(false);
		expect(tokenMatches(undefined, undefined)).toBe(false);
		expect(tokenMatches("short", "short")).toBe(false);
		const thirtyOne = "x".repeat(31);
		expect(tokenMatches(thirtyOne, thirtyOne)).toBe(false);
		const thirtyTwo = "x".repeat(32);
		expect(tokenMatches(thirtyTwo, thirtyTwo)).toBe(true);
	});
	test("a longer minimum can be asked for", () => {
		expect(tokenMatches(TOKEN, TOKEN, 41)).toBe(false);
	});
});
