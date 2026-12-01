import type { TriageConfidence, TriagePriority, TriageVerdict } from "../val/TriageAnswerSchema";

/** One record of the report triage's ledger (`.report-triage/<id>.json`; scripts/report-triage.ts). */
export interface ReportTriageRecord {
	id: string;
	/** The report as filed: private, kept in the gitignored ledger and the owner's digest only. */
	report: { title: string; body: string; pageUrl: string; userAgent: string; createdAt: number };
	diagnosedAt: string;
	model: string;
	priority: TriagePriority;
	verdict: TriageVerdict;
	confidence: TriageConfidence;
	summary: string;
	diagnosis: string;
	risk: string;
	recommendation: string;
	question: string;
	/** The paths the agent named. */
	files: string[];
	publicSummary: string;
	/** pr: a draft pull request opened; proposed: a fix not opened (notOpenedBecause says why). */
	outcome: "pr" | "proposed" | "needs-input" | "no-action";
	notOpenedBecause?: string;
	branch?: string;
	pr?: string;
	/** The proposed diff, as a file beside the record. */
	patch?: string;
	/** The paths the patch touches, from `git apply --numstat`. */
	patchFiles?: string[];
	warnings: string[];
	costUsd: number;
	durationMs: number;
	/** A --dry record: written so the run shows, never counted as a record. */
	dryRun?: boolean;
}

export interface ReportTriageDigestInput {
	/** The run's day, YYYY-MM-DD. */
	date: string;
	/** This run's records (dry-run records left out). */
	records: ReportTriageRecord[];
	/** The approved feature requests added to docs/backlog.md, and its pull request; `wouldAdd` when nothing was pushed. */
	backlog: { titles: string[]; pr?: string; wouldAdd?: boolean };
	failures: { what: string; error: string }[];
	/**
	 * Reports this run closed as complete: still open, and their fix is on production, either the
	 * pull request the triage opened for them (merged) or a commit whose `Fixes-Report` trailer
	 * names them. `fix` is that pull request's or commit's address on GitHub.
	 */
	closed?: { id: string; title: string; fix: string }[];
	/** Open bug reports with no record after the run. */
	waiting: number;
	dryRun?: boolean;
}

const escape = (text: string) =>
	text.replace(
		/[&<>"']/g,
		(c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
	);
const oneLine = (s: string, max = 200) => {
	const t = s.replace(/\s+/g, " ").trim();
	return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** A link only for an http(s) address; anything else is text. */
const link = (url: string) =>
	/^https?:\/\/[^\s"'<>]+$/.test(url) ? `<a href="${escape(url)}">${escape(url)}</a>` : escape(url);

interface Section {
	heading: string;
	text: string[];
	html: string[];
}

/** The subject: counts only, each left out at zero. No user text reaches a header. */
function subjectOf(
	input: ReportTriageDigestInput,
	n: { prs: number; needs: number; closed: number },
): string {
	const counts: [number, string][] = [
		[input.records.length, plural(input.records.length, "report", "reports")],
		[n.prs, plural(n.prs, "pull request", "pull requests")],
		[n.needs, `${n.needs} need${n.needs === 1 ? "s" : ""} you`],
		[n.closed, `${n.closed} closed`],
		[input.backlog.titles.length, `${input.backlog.titles.length} to the backlog`],
		[input.failures.length, `${input.failures.length} failed`],
	];
	const parts = counts.filter(([count]) => count > 0).map(([, said]) => said);
	return `${input.dryRun ? "[dry run] " : ""}Report triage ${input.date}: ${parts.join(", ") || "nothing new"}`;
}

/**
 * The report triage's daily email to the owner (docs/security.md "Report
 * triage"): a subject of counts only (no user text reaches a header), and
 * the same sections as plain text (also the Markdown kept under
 * `.report-triage/digests/`) and as HTML with every user text escaped and
 * only http(s) addresses linked. In order: what needs the
 * owner's direction (with the report's own words, which the email may
 * quote: it is private), the pull requests opened, the reports closed
 * because their fix reached production, fixes proposed but not
 * opened and why, no action, the backlog, failures, and how many open bug
 * reports wait for a later run.
 */
export function reportTriageDigest(input: ReportTriageDigestInput): {
	subject: string;
	text: string;
	html: string;
} {
	const by = (o: ReportTriageRecord["outcome"]) => input.records.filter((r) => r.outcome === o);
	const needs = by("needs-input");
	const prs = by("pr");
	const proposed = by("proposed");
	const none = by("no-action");
	const closed = input.closed ?? [];

	const subject = subjectOf(input, {
		prs: prs.length,
		needs: needs.length,
		closed: closed.length,
	});

	const list = (heading: string, items: { text: string; html: string }[]): Section => ({
		heading,
		text: items.length ? items.map((i) => `- ${i.text}`) : ["None."],
		html: items.length
			? [`<ul>${items.map((i) => `<li>${i.html}</li>`).join("")}</ul>`]
			: ["<p>None.</p>"],
	});

	const sections: Section[] = [
		{
			heading: "Needs your direction",
			text: needs.length
				? needs.flatMap((r) => [
						`### [${r.priority}] ${oneLine(r.summary, 120)}`,
						"",
						`Report ${r.id}, "${oneLine(r.report.title, 200)}", filed ${day(r.report.createdAt)}`,
						`Page: ${r.report.pageUrl || "(none)"}`,
						"They wrote:",
						...r.report.body
							.slice(0, 1500)
							.split("\n")
							.map((l) => `> ${l}`),
						"",
						`Diagnosis: ${r.diagnosis}`,
						`Question: ${r.question || "(none given)"}`,
						"",
					])
				: ["None."],
			html: needs.length
				? needs.map(
						(r) =>
							`<h3>[${escape(r.priority)}] ${escape(oneLine(r.summary, 120))}</h3>
<p>Report ${escape(r.id)}, &ldquo;${escape(oneLine(r.report.title, 200))}&rdquo;, filed ${day(r.report.createdAt)}<br>Page: ${escape(r.report.pageUrl || "(none)")}</p>
<blockquote style="white-space:pre-wrap;border-left:3px solid #cbd2d9;margin:0 0 12px;padding-left:12px">${escape(r.report.body.slice(0, 1500))}</blockquote>
<p><strong>Diagnosis:</strong> ${escape(r.diagnosis)}</p>
<p><strong>Question:</strong> ${escape(r.question || "(none given)")}</p>`,
					)
				: ["<p>None.</p>"],
		},
		list(
			"Pull requests opened",
			prs.map((r) => ({
				text: `${oneLine(r.summary, 120)}: ${r.pr ?? "?"} (priority ${r.priority}, confidence ${r.confidence})`,
				html: `${escape(oneLine(r.summary, 120))}: ${link(r.pr ?? "?")} (priority ${escape(r.priority)}, confidence ${escape(r.confidence)})`,
			})),
		),
		list(
			"Closed: the fix is on production",
			closed.map((c) => {
				const line = `${oneLine(c.title, 120)} (report ${c.id}): `;
				return { text: `${line}${c.fix}`, html: `${escape(line)}${link(c.fix)}` };
			}),
		),
		list(
			"Fixes proposed but not opened",
			proposed.map((r) => {
				const reason = oneLine(r.notOpenedBecause ?? "no reason recorded", 400);
				const patch = r.patch ? `. Patch: ${r.patch}` : "";
				return {
					text: `${oneLine(r.summary, 120)} (report ${r.id}): not opened because ${reason}${patch}`,
					html: escape(
						`${oneLine(r.summary, 120)} (report ${r.id}): not opened because ${reason}${patch}`,
					),
				};
			}),
		),
		list(
			"No action",
			none.map((r) => {
				const line = `${oneLine(r.report.title, 120)} (report ${r.id}): ${oneLine(r.recommendation)}`;
				return { text: line, html: escape(line) };
			}),
		),
		(() => {
			const s = list(
				"Added to the backlog",
				input.backlog.titles.map((t) => ({ text: oneLine(t, 120), html: escape(oneLine(t, 120)) })),
			);
			if (input.backlog.titles.length && input.backlog.wouldAdd) {
				s.text.push("", "Would be added (no pull request this run).");
				s.html.push("<p>Would be added (no pull request this run).</p>");
			} else if (input.backlog.pr) {
				s.text.push("", `Pull request: ${input.backlog.pr}`);
				s.html.push(`<p>Pull request: ${link(input.backlog.pr)}</p>`);
			}
			return s;
		})(),
		list(
			"Failures",
			input.failures.map((f) => {
				const line = `${f.what}: ${oneLine(f.error.split("\n")[0], 300)}`;
				return { text: line, html: escape(line) };
			}),
		),
	];
	const waiting = input.waiting
		? `${plural(input.waiting, "open bug report is", "open bug reports are")} still waiting for a later run.`
		: "No open bug report is waiting.";

	const text = [
		`# Report triage, ${input.date}${input.dryRun ? " (dry run)" : ""}`,
		"",
		...sections.flatMap((s) => [`## ${s.heading}`, "", ...s.text, ""]),
		waiting,
		"",
	]
		.join("\n")
		.replace(/\n{3,}/g, "\n\n");
	const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2933;max-width:680px">
<h1 style="font-size:20px">Report triage, ${escape(input.date)}${input.dryRun ? " (dry run)" : ""}</h1>
${sections.map((s) => `<h2 style="font-size:17px;margin-top:24px">${escape(s.heading)}</h2>\n${s.html.join("\n")}`).join("\n")}
<p style="margin-top:24px">${escape(waiting)}</p>
</div>`;
	return { subject, text, html };
}
