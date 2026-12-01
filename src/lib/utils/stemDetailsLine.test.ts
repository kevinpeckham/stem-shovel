import { describe, expect, test } from "vite-plus/test";
import { stemDetailsLine } from "./stemDetailsLine";

describe("stemDetailsLine", () => {
	test("the instrument and the player, joined; either alone; nothing when neither is given", () => {
		expect(stemDetailsLine({ instrument: "Bass guitar", player: "Kevin" })).toBe(
			"Bass guitar · Kevin",
		);
		expect(stemDetailsLine({ instrument: " Drums ", player: "" })).toBe("Drums");
		expect(stemDetailsLine({ instrument: "", player: "Mara" })).toBe("Mara");
		expect(stemDetailsLine({ instrument: "", player: "  " })).toBe("");
		expect(stemDetailsLine(undefined)).toBe("");
		expect(stemDetailsLine({})).toBe("");
	});
});
