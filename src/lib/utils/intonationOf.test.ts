import { describe, expect, test } from "vite-plus/test";
import { intonationOf } from "./intonationOf";

describe("intonationOf", () => {
	test("is in tune within five cents either side, inclusive, and sharp or flat beyond", () => {
		expect(intonationOf(0)).toBe("in tune");
		expect(intonationOf(5)).toBe("in tune");
		expect(intonationOf(-5)).toBe("in tune");
		expect(intonationOf(5.1)).toBe("sharp");
		expect(intonationOf(-5.1)).toBe("flat");
		expect(intonationOf(31)).toBe("sharp");
		expect(intonationOf(-48)).toBe("flat");
	});
});
