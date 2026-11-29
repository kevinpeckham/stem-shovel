/**
 * A user's text made safe for one line of a Markdown file (docs/backlog.md,
 * through the report triage's backlog pull request): line breaks and runs
 * of whitespace become one space; control and invisible formatting
 * characters (zero-width, bidirectional overrides) go; it is cut to `max`
 * characters with an ellipsis; Markdown and HTML special characters are
 * backslash-escaped; and nothing can render as a link: a URL scheme's colon,
 * a `www.` host's dot and every `@` are defanged (`https\[:\]//…`).
 */
export function backlogText(text: string, max: number): string {
	const oneLine = text
		.replace(/[\t\n\v\f\r]/g, " ")
		.replace(/[\p{Cc}\p{Cf}]/gu, "")
		.replace(/\s+/g, " ")
		.trim();
	const chars = Array.from(oneLine);
	const cut = chars.length > max ? chars.slice(0, Math.max(0, max - 1)).join("") : oneLine;
	const escaped = cut
		.replace(/[\\`*_{}[\]()<>#+!|~&]/g, "\\$&")
		.replace(/\b(https?|ftp|file|javascript|data|vbscript|mailto):/gi, "$1\\[:\\]")
		.replace(/\bwww\./gi, "www\\[.\\]")
		.replace(/@/g, "\\[at\\]");
	return chars.length > max ? `${escaped}…` : escaped;
}
