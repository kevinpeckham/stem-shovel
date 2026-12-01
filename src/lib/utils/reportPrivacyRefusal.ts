const RUN = 8;
const TITLE_WORDS = 4;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
/**
 * What a credential looks like: a private key block, a JWT, and any run of 32 or more
 * token characters that mixes letters and digits (1Password's `ops_…`, GitHub's, Resend's,
 * Vercel's and AWS's keys all are). A long hash in a test is refused too: it stays a proposal.
 */
const KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const JWT = /\beyJ[\w-]{8,}\.[\w-]{8,}\./;
const LONG_TOKEN = /[A-Za-z0-9_+=-]{32,}/g; // no "/": a long path is not a token
/** A line git could read as a `Fixes-Report` trailer: any letter case, spaces before the key or the colon. */
const FIXES_REPORT_LINE = /^[ \t]*fixes-report[ \t]*:/im;
const looksLikeSecret = (text: string) =>
	KEY_BLOCK.test(text) ||
	JWT.test(text) ||
	[...text.matchAll(LONG_TOKEN)].some((m) => /\d/.test(m[0]) && /[A-Za-z]/.test(m[0]));

/** Lowercased words with the punctuation around each dropped; whitespace of any kind splits. */
function words(text: string): string[] {
	return text
		.toLowerCase()
		.split(/\s+/)
		.map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
		.filter(Boolean);
}
const gramsOf = (ws: string[], n: number) =>
	Array.from({ length: Math.max(0, ws.length - n + 1) }, (_, i) => ws.slice(i, i + n).join(" "));

/** The page URL's path segments that name something of the reporter's (an account, project, song, id). */
function slugsOf(pageUrl: string, staticSegments: Set<string>): string[] {
	let path = pageUrl;
	try {
		path = new URL(pageUrl).pathname;
	} catch {
		path = pageUrl.split(/[?#]/)[0];
	}
	return [
		...new Set(
			path
				.split("/")
				.map((s) => {
					try {
						return decodeURIComponent(s).toLowerCase();
					} catch {
						return s.toLowerCase();
					}
				})
				.filter((s) => s.length >= 3 && !staticSegments.has(s)),
		),
	];
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Why the report triage may not publish this text in a pull request on the
 * public repository, or null when it may (docs/security.md "Report
 * triage"). `texts` are the pull request's title and body and the commit
 * message; `addedLines` the patch's added lines. Refused: any run of 8 or
 * more consecutive words of the report's title or body (case and spacing
 * ignored, punctuation around words too); the whole title when it has 4
 * words or more; a segment of the report's page path that is not a static
 * route segment (the account, project and song slugs, an id), as a whole
 * word; and an email address that `knownEmails` (those already in the
 * files being patched) does not hold; anything shaped like a credential
 * (the reason never repeats it); and, in `texts` only, a GitHub
 * @-mention (GitHub would notify that account) and a line starting with
 * `Fixes-Report:` (merged to main, it would close a report: docs/security.md
 * "Closing a report").
 */
export function reportPrivacyRefusal(input: {
	report: { title: string; body: string; pageUrl: string };
	texts: string[];
	addedLines: string[];
	knownEmails: string[];
	staticSegments: Iterable<string>;
}): string | null {
	const outText = [...input.texts, input.addedLines.join("\n")].join("\n");
	const out = words(outText);
	const outGrams = new Set(gramsOf(out, RUN));
	for (const source of [input.report.title, input.report.body]) {
		const hit = gramsOf(words(source), RUN).find((g) => outGrams.has(g));
		if (hit) return `the text quotes ${RUN} or more consecutive words of the report ("${hit}")`;
	}
	const title = words(input.report.title);
	if (title.length >= TITLE_WORDS && new Set(gramsOf(out, title.length)).has(title.join(" ")))
		return "the text quotes the report's title";
	const lower = outText.toLowerCase();
	for (const slug of slugsOf(input.report.pageUrl, new Set(input.staticSegments))) {
		if (new RegExp(`(^|[^a-z0-9_-])${escapeRe(slug)}($|[^a-z0-9_-])`).test(lower))
			return `the text names "${slug}" from the report's page address`;
	}
	const known = new Set(input.knownEmails.map((e) => e.toLowerCase()));
	const stray = [...outText.matchAll(EMAIL)]
		.map((m) => m[0])
		.find((e) => !known.has(e.toLowerCase()));
	if (stray) return `the text has an email address the patched files do not (${stray})`;
	// A second line of defense behind the agent's confinement to its worktree: a key must never reach a public PR.
	if (looksLikeSecret(outText))
		return "the text has something shaped like a credential (a key block, a JWT or a long token)";
	// GitHub notifies whoever a pull request's text @-mentions; the patch's code (`@sveltejs/kit`) is not text.
	const mention = input.texts
		.join("\n")
		.replace(EMAIL, "")
		.match(/(?:^|[^\w.@/-])(@[a-z0-9][a-z0-9-]*)/im);
	if (mention) return `the text @-mentions ${mention[1]}`;
	// Merged to main, a Fixes-Report line would be the trailer that closes some other report.
	if (FIXES_REPORT_LINE.test(input.texts.join("\n")))
		return "the text has a Fixes-Report line (merged, it would close a report)";
	return null;
}
