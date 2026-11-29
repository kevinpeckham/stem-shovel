import { describe, expect, test } from "vite-plus/test";
import { reportPatchRefusal } from "./reportPatchRefusal";

const diff = (path: string, extra = "") =>
	`diff --git a/${path} b/${path}\n${extra}--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-a\n+b\n`;

describe("reportPatchRefusal", () => {
	test("a few files under src/ and tests/ pass", () => {
		const paths = ["src/lib/utils/x.ts", "src/lib/utils/x.test.ts", "tests/e2e/y.spec.ts"];
		expect(reportPatchRefusal(paths, paths.map((p) => diff(p)).join(""))).toBeNull();
	});
	test("no file at all is refused", () => {
		expect(reportPatchRefusal([], "")).toMatch(/no file/);
	});
	test("more than six files is refused", () => {
		const paths = Array.from({ length: 7 }, (_, i) => `src/f${i}.ts`);
		expect(reportPatchRefusal(paths, "")).toMatch(/7 files/);
	});
	test("scripts/ and anything else outside src/ and tests/ is refused", () => {
		expect(reportPatchRefusal(["scripts/report-triage.ts"], "")).toMatch(/outside src\/, tests\//);
		expect(reportPatchRefusal(["README.md"], "")).toMatch(/README\.md/);
		expect(reportPatchRefusal(["srcx/a.ts"], "")).toMatch(/outside/);
	});
	test("the shared denied list applies under src/ too", () => {
		expect(reportPatchRefusal(["src/lib/server/db/schema/song.ts"], "")).toMatch(
			/not to be changed/,
		);
		expect(reportPatchRefusal(["src/package.json"], "")).toMatch(/not to be changed/);
	});
	test("the triage's own gate, the preview bypass and the hooks are off limits", () => {
		for (const p of [
			"src/routes/api/triage/reports/+server.ts",
			"src/routes/api/triage/x.ts",
			"src/lib/server/previewAuth.ts",
			"src/hooks.server.ts",
		])
			expect(reportPatchRefusal([p], ""), p).toMatch(/not to be changed/);
		// A neighbor that only shares a prefix is fine.
		expect(
			reportPatchRefusal(["src/routes/api/triaged.ts"], diff("src/routes/api/triaged.ts")),
		).toBeNull();
	});
	test("a path that climbs, is absolute or carries a control character is refused", () => {
		expect(reportPatchRefusal(["src/../.env.local"], "")).toMatch(/unsafe path/);
		expect(reportPatchRefusal(["/etc/passwd"], "")).toMatch(/unsafe path|outside/);
		expect(reportPatchRefusal(["src/a\nb.ts"], "")).toMatch(/unsafe path/);
	});
	test("a symlink, an executable or a binary change is refused", () => {
		expect(reportPatchRefusal(["src/a.ts"], diff("src/a.ts", "new file mode 120000\n"))).toMatch(
			/mode 120000/,
		);
		expect(
			reportPatchRefusal(["src/a.ts"], diff("src/a.ts", "old mode 100644\nnew mode 100755\n")),
		).toMatch(/mode 100755/);
		expect(
			reportPatchRefusal(
				["src/a.ts"],
				"diff --git a/src/a.ts b/src/a.ts\nGIT binary patch\nliteral 1\n",
			),
		).toMatch(/binary/);
		expect(reportPatchRefusal(["src/a.ts"], diff("src/a.ts", "new file mode 100644\n"))).toBeNull();
	});
});
