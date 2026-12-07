import { describe, expect, it } from "vite-plus/test";
import { demoPlayRefusal } from "./demoPlayRefusal";

/** What a browser's `play()` rejects with: a DOMException, told apart by its name. */
const refused = (name: string) => Object.assign(new Error("refused"), { name });

describe("demoPlayRefusal", () => {
	it("a file the browser cannot play, before its MP3 copy exists, is a passing notice that says the copy is coming", () => {
		const told = demoPlayRefusal(refused("NotSupportedError"), false);
		expect(told?.kind).toBe("info");
		expect(told?.message).toMatch(/as it was uploaded/);
		expect(told?.message).toMatch(/MP3 copy/);
	});

	it("an MP3 copy the browser cannot play is an error", () => {
		const told = demoPlayRefusal(refused("NotSupportedError"), true);
		expect(told?.kind).toBe("error");
		expect(told?.message).not.toMatch(/MP3 copy/);
	});

	it("says nothing for a play another one interrupted, a blocked autoplay, or no error at all", () => {
		expect(demoPlayRefusal(refused("AbortError"), false)).toBeNull();
		expect(demoPlayRefusal(refused("NotAllowedError"), false)).toBeNull();
		expect(demoPlayRefusal(undefined, false)).toBeNull();
		expect(demoPlayRefusal("NotSupportedError", true)).toBeNull();
	});
});
