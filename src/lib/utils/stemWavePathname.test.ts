import { expect, test } from "vite-plus/test";
import { stemWavePathname } from "./stemWavePathname";

test("a rendition's detail peaks sit beside it under its stamped name", () => {
	expect(stemWavePathname("accounts/a/songs/s/st1.play-mx1.m4a")).toBe(
		"accounts/a/songs/s/st1.play-mx1.wave",
	);
	expect(stemWavePathname("accounts/a/songs/s/st1-v2.play-mx1.m9x.m4a")).toBe(
		"accounts/a/songs/s/st1-v2.play-mx1.m9x.wave",
	);
});
