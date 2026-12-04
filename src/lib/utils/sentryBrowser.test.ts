import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

/** Every source file under a folder, tests left out. */
function sources(folder: string): string[] {
	return readdirSync(folder, { withFileTypes: true, recursive: true })
		.filter((entry) => entry.isFile() && /\.(ts|svelte)$/.test(entry.name))
		.map((entry) => join(entry.parentPath, entry.name))
		.filter((file) => !file.endsWith(".test.ts"));
}

describe("Sentry in the browser's script", () => {
	it("is never imported whole by a dynamic import: that keeps every export of the SDK in the script every page loads", () => {
		// `await import("@sentry/sveltekit")` hands the caller the SDK's whole namespace, so the
		// bundler can drop nothing from it (replay, feedback, profiling and the rest stayed in
		// the shared chunk: 153 kB gzip). Code that reports from the browser imports
		// `#lib/utils/sentryBrowser.js` that way; only hooks.client.ts imports the SDK itself.
		const offenders = sources("src").filter((file) =>
			/import\(\s*["']@sentry\/(sveltekit|svelte|browser)["']\s*\)/.test(
				readFileSync(file, "utf8"),
			),
		);
		expect(offenders).toEqual([]);
	});

	it("is imported statically by the client hooks alone", () => {
		const importers = sources("src").filter((file) =>
			/from\s+["']@sentry\/sveltekit["']/.test(readFileSync(file, "utf8")),
		);
		expect(importers.sort()).toEqual(["src/hooks.client.ts", "src/lib/utils/sentryBrowser.ts"]);
	});
});
