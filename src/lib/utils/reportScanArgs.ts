export interface ReportScanArgs {
	/** Build the scan from the database varlock resolves instead of the endpoint. */
	db: boolean;
	jsonFile: string | null;
}

/** The arguments of scripts/report-scan.ts (`bun run reports:scan`), or what is wrong with them. */
export function reportScanArgs(args: string[]): ReportScanArgs | { error: string } {
	let jsonFile: string | null = null;
	let db = false;
	const unknown: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === "--json") {
			const file = args[++i];
			if (!file || file.startsWith("--")) return { error: "--json needs a file name" };
			jsonFile = file;
		} else if (arg === "--db") db = true;
		else unknown.push(arg);
	}
	if (unknown.length > 0) return { error: `unknown argument: ${unknown.join(" ")}` };
	return { db, jsonFile };
}
