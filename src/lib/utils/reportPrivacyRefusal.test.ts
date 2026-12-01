import { describe, expect, test } from "vite-plus/test";
import { reportPrivacyRefusal } from "./reportPrivacyRefusal";

const report = {
	title: "Play button does nothing",
	body: "When I press play on the song page nothing happens at all, and the timer just stays at zero.",
	pageUrl: "https://www.stemshovel.com/the-loud-band/projects/first-album/opening-song?x=1",
};
const STATIC = ["projects", "sessions", "settings", "chart", "docs"];
const check = (texts: string[], addedLines: string[] = [], knownEmails: string[] = []) =>
	reportPrivacyRefusal({ report, texts, addedLines, knownEmails, staticSegments: STATIC });

describe("reportPrivacyRefusal", () => {
	test("text in the agent's own words passes", () => {
		expect(
			check(
				[
					"fix: start playback when the first stem has decoded",
					"The transport waited for every stem before it started, so one slow decode held it at zero.",
				],
				["\tif (!ready) return;"],
			),
		).toBeNull();
	});
	test("eight consecutive words of the report, in any case and spacing, are refused", () => {
		expect(
			check(["Users said: when I PRESS play on\n the   song page nothing happens, oddly."]),
		).toMatch(/quotes 8 or more consecutive words/);
	});
	test("seven are not", () => {
		expect(check(["when I press play on the song, it fails"])).toBeNull();
	});
	test("punctuation around the words does not hide a quotation", () => {
		expect(check(['"nothing happens at all and the timer just stays"'])).toMatch(
			/consecutive words/,
		);
	});
	test("a quotation in the patch's added lines is refused too", () => {
		expect(check([], ["// the timer just stays at zero. when I press play on"])).toBeNull();
		expect(check([], ["// nothing happens at all, and the timer just stays at zero."])).toMatch(
			/consecutive words/,
		);
	});
	test("the report's whole title is refused when it has four words or more", () => {
		expect(check(["fix: play button does nothing"])).toMatch(/title/);
	});
	test("the account, project and song segments of the page URL are refused", () => {
		expect(check(["Seen on the-loud-band's page"])).toMatch(/the-loud-band/);
		expect(check([], ['const fixture = "first-album";'])).toMatch(/first-album/);
		expect(check(["Opening-Song broke"])).toMatch(/opening-song/);
	});
	test("a static route segment, or a slug inside a longer word, is not a finding", () => {
		expect(check(["The projects page and its settings"])).toBeNull();
		expect(check(["xthe-loud-bandx"])).toBeNull();
	});
	test("an email address is refused unless the patched file already has it", () => {
		expect(check(["Reported by someone@example.com"])).toMatch(/email address/);
		expect(check([], ['const to = "support@stemshovel.com";'])).toMatch(/support@stemshovel\.com/);
		expect(
			check([], ['const to = "Support@StemShovel.com";'], ["support@stemshovel.com"]),
		).toBeNull();
	});
	test("a GitHub @-mention in the pull request's text is refused; one in the patch's code is not", () => {
		expect(check(["Thanks @someone for the report"])).toMatch(/mention/);
		expect(check(["(@someone)"])).toMatch(/@someone/);
		expect(check([], ['import { error } from "@sveltejs/kit";'])).toBeNull();
	});
	test("a Fixes-Report line in the pull request's text is refused in any letter case and indent; the words mid-line and in the patch's code are not", () => {
		// Merged to main, such a line would be the trailer that closes some other report.
		for (const text of [
			"Fixes-Report: Other00000000001",
			"The summary.\n\nfixes-report: Other00000000001",
			"The summary.\n   FIXES-REPORT : Other00000000001",
			"The summary.\n\tFixes-Report:Other00000000001",
		])
			expect(check([text])).toMatch(/Fixes-Report/);
		expect(check(["fix: the Fixes-Report: line is mid-sentence here"])).toBeNull();
		expect(check(["A Fixes-Report trailer names a report."])).toBeNull();
		expect(check([], ['const line = "Fixes-Report: Other00000000001";'])).toBeNull();
		expect(check([], ["Fixes-Report: Other00000000001"])).toBeNull();
	});
	test("anything shaped like a credential is refused, without repeating it", () => {
		// Built here, not written out: the repository's secret scan flags a token-shaped literal (v0.273.0's push to main).
		const token = `ops_${"aB3".repeat(11)}`;
		const refusal = check(["See the token"], [`const t = "${token}";`]);
		expect(refusal).toMatch(/credential/);
		expect(refusal).not.toContain(token);
		expect(check(["-----BEGIN OPENSSH PRIVATE KEY-----"])).toMatch(/credential/);
		expect(check([], ["const j = 'eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.sig';"])).toMatch(/credential/);
		expect(check([], [`const ghp = "ghp_${"a1".repeat(18)}";`])).toMatch(/credential/);
	});
	test("long words, paths and identifiers without digits are not credentials", () => {
		expect(
			check(
				[
					"src/lib/components/drum-machine/v2/patterns/swing16/reportPrivacyRefusal.ts and the transportAnalyserNodeConnector",
				],
				["import { someVeryLongIdentifierWithoutAnyDigitsAtAll } from './x';"],
			),
		).toBeNull();
	});
	test("a page URL that is not a URL is read as a path", () => {
		expect(
			reportPrivacyRefusal({
				report: { ...report, pageUrl: "/the-loud-band/sessions" },
				texts: ["the-loud-band"],
				addedLines: [],
				knownEmails: [],
				staticSegments: STATIC,
			}),
		).toMatch(/the-loud-band/);
	});
});
