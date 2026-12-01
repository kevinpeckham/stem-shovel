import { describe, expect, test } from "vite-plus/test";
import { REPORT_FIX_LOG_FORMAT, reportFixCommits } from "./reportFixCommits";

const US = "\x1f";
const RS = "\x1e";

/**
 * What `git log --format=<REPORT_FIX_LOG_FORMAT>` printed (git 2.43) for a throwaway
 * repository, newest first: a commit whose trailer key has a space before the colon and an
 * indented continuation line (unfolded into one malformed value), one with no trailer, one
 * naming the id only in its subject, one with three trailers in three letter cases (one id
 * malformed), one naming an id only in a body paragraph, and one plain trailer. Git's own
 * trailer parsing leaves the subject and the body paragraph out.
 */
const REAL = [
	`0414d69cb6ae826e49b6da5687d347317ace12d2${US}SpacedSep0000000001 Fixes-Report: Indented00000000001`,
	`708d02d1219e94e50c34120b1bbdb1d144532bba${US}`,
	`49cacc0a2b1b9ba5e7f138ce3be26107c891da02${US}`,
	`7eb0222794b3595262ef5b3d7d33598dc9c5353a${US}lowerCaseTrailer0001${RS}UpperCaseTrailer0002${RS}bad id with spaces`,
	`aa4909fe611a7405aaa72f2b5a1e7745c44b9e5f${US}`,
	`0120a26d01d10a33769946b2d0df0397c94591db${US}AbCdEf0123456789xyzQW`,
	"",
].join("\n");

describe("reportFixCommits", () => {
	test("the format asks git for the trailer by key, values only, unfolded, with separators no message holds", () => {
		expect(REPORT_FIX_LOG_FORMAT).toBe(
			"%H%x1f%(trailers:key=Fixes-Report,valueonly=true,unfold=true,separator=%x1e)",
		);
	});
	test("git's real output: each well-formed id maps to the commit whose trailer names it", () => {
		expect(reportFixCommits(REAL)).toEqual(
			new Map([
				["lowerCaseTrailer0001", "7eb0222794b3595262ef5b3d7d33598dc9c5353a"],
				["UpperCaseTrailer0002", "7eb0222794b3595262ef5b3d7d33598dc9c5353a"],
				["AbCdEf0123456789xyzQW", "0120a26d01d10a33769946b2d0df0397c94591db"],
			]),
		);
	});
	test("when several commits name one report, the newest (first in the log) wins", () => {
		const log = [
			`${"b".repeat(40)}${US}Shared00000000001`,
			`${"a".repeat(40)}${US}Shared00000000001${RS}Other000000000001`,
		].join("\n");
		expect(reportFixCommits(log)).toEqual(
			new Map([
				["Shared00000000001", "b".repeat(40)],
				["Other000000000001", "a".repeat(40)],
			]),
		);
	});
	test("values are trimmed; ids isReportId refuses are ignored", () => {
		const log = `${"c".repeat(40)}${US}  Trimmed000000001  ${RS}-flagLike0001${RS}short${RS}../../etc/x${RS}`;
		expect(reportFixCommits(log)).toEqual(new Map([["Trimmed000000001", "c".repeat(40)]]));
	});
	test("blank lines, lines without a full hash or separator, and an empty log give nothing", () => {
		expect(reportFixCommits("")).toEqual(new Map());
		const log = [
			"",
			"   ",
			"Fixes-Report: Loose000000000001",
			`notahash${US}Loose000000000002`,
			`${"d".repeat(39)}${US}Loose000000000003`,
			`${"e".repeat(40)}Loose000000000004`,
			`${"F".repeat(40)}${US}Loose000000000005`,
		].join("\n");
		expect(reportFixCommits(log)).toEqual(new Map());
	});
	test("Windows line endings do not reach the id", () => {
		expect(reportFixCommits(`${"1".repeat(40)}${US}CrLf000000000001\r\n`)).toEqual(
			new Map([["CrLf000000000001", "1".repeat(40)]]),
		);
	});
});
