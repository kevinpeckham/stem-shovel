/**
 * The report triage's query (docs/security.md "Report triage"), shared by
 * the endpoint (`listTriageReports` in src/lib/server/data.ts) and
 * `bun run reports:scan --db`: the open bug reports and the open feature
 * requests a system admin approved, with the vote score, newest first. No
 * column about who filed a report is selected (no user id, name or
 * address); src/lib/utils/triageReportOf.ts maps a row.
 */
export const TRIAGE_REPORTS_SQL = `select r.id, r.kind, r.status, r.priority, r.title, r.body,
		r.page_url, r.user_agent, r.flags, r.response, r.created_at, r.approved_at,
		coalesce((select sum(v.value) from bug_report_vote v where v.report_id = r.id), 0) as score
	from bug_report r
	where r.status = 'open'
		and (r.kind = 'bug' or (r.kind = 'feature' and r.approved_at is not null))
	order by r.created_at desc`;
