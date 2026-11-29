import { AUTOFIX_DENIED_PATHS } from "../constants/autofixDeniedPaths";

const MAX_FILES = 6;
const ALLOWED_PREFIXES = ["src/", "tests/"];
/** What gates the triage itself, or who is signed in: never changed by an automatic fix. */
const TRIAGE_DENIED: readonly RegExp[] = [
	/^src\/routes\/api\/triage\//,
	/^src\/lib\/server\/previewAuth\.ts$/,
	/^src\/hooks\.server\.ts$/,
];

/**
 * Why a proposed patch may not become the report triage's pull request, or
 * null when it may (docs/security.md "Report triage"). `paths` come from
 * `git apply --numstat` (src/lib/utils/numstatPaths.ts), never from the
 * agent; `patch` is the diff's text, read for file modes and binary hunks.
 * At most six files, all under src/ or tests/ (not scripts/, which runs on
 * the VM), none in the shared denied list or the triage's own, no path that
 * climbs or carries a control character, and only plain files (no symlink,
 * no executable bit, no binary).
 */
export function reportPatchRefusal(paths: string[], patch: string): string | null {
	if (paths.length === 0) return "the patch touches no file";
	if (paths.length > MAX_FILES) return `${paths.length} files changed (at most ${MAX_FILES})`;
	const unsafe = paths.filter(
		(p) =>
			p.split("/").some((s) => s === ".." || s === ".") ||
			// oxlint-disable-next-line no-control-regex -- control characters are what this looks for
			/[\0-\x1f\x7f\\]/.test(p) ||
			p.startsWith("/"),
	);
	if (unsafe.length) return `unsafe path: ${unsafe.map((p) => JSON.stringify(p)).join(", ")}`;
	const outside = paths.filter((p) => !ALLOWED_PREFIXES.some((x) => p.startsWith(x)));
	if (outside.length) return `outside src/, tests/: ${outside.join(", ")}`;
	const denied = paths.filter((p) =>
		[...AUTOFIX_DENIED_PATHS, ...TRIAGE_DENIED].some((re) => re.test(p)),
	);
	if (denied.length) return `not to be changed by an automatic fix: ${denied.join(", ")}`;
	if (/^GIT binary patch$|^Binary files /m.test(patch)) return "the patch has a binary change";
	const modes = [
		...patch.matchAll(/^(?:new file mode|deleted file mode|old mode|new mode) (\d+)$/gm),
	]
		.map((m) => m[1])
		.filter((mode) => mode !== "100644");
	if (modes.length)
		return `the patch sets file mode ${[...new Set(modes)].join(", ")} (only 100644)`;
	return null;
}
