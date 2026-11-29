/**
 * Paths an automatic fix never changes, whatever its prefix: the package and
 * lockfile, migrations, the Vercel config, the CI workflows, the env schema,
 * the release files and the database schema. Read by both triage pipelines
 * (scripts/sentry-diagnose.ts, scripts/report-triage.ts; docs/security.md
 * "Sentry triage", "Report triage").
 */
export const AUTOFIX_DENIED_PATHS: readonly RegExp[] = [
	/(^|\/)package\.json$/,
	/(^|\/)bun\.lockb?$/,
	/^drizzle\//,
	/^vercel\.json$/,
	/^\.github\//,
	/^\.env\.schema$/,
	/^CHANGELOG\.md$/,
	/^RELEASES\.md$/,
	/^src\/lib\/server\/db\/schema\//,
];
