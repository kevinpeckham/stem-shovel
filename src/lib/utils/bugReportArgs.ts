export interface BugReportArgs {
	kind: "bug" | "feature";
	/** Every status, not only open. */
	all: boolean;
	/** Only the feature requests approved for the public page. */
	approved: boolean;
	/** With each reporter's name and addresses. */
	who: boolean;
	jsonFile: string | null;
}

const FLAGS = ["--features", "--all", "--approved", "--who"];

/** The arguments of scripts/bug-reports.ts (`bun run db:bug-reports`), or what is wrong with them. */
export function bugReportArgs(args: string[]): BugReportArgs | { error: string } {
	let jsonFile: string | null = null;
	const unknown: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === "--json") {
			const file = args[++i];
			if (!file || file.startsWith("--")) return { error: "--json needs a file name" };
			jsonFile = file;
		} else if (!FLAGS.includes(arg)) unknown.push(arg);
	}
	if (unknown.length > 0) return { error: `unknown argument: ${unknown.join(" ")}` };
	return {
		kind: args.includes("--features") ? "feature" : "bug",
		all: args.includes("--all"),
		approved: args.includes("--approved"),
		who: args.includes("--who"),
		jsonFile,
	};
}
