import { isReportId } from "./isReportId";

export interface ReportTriageArgs {
	scan: string;
	/** Bug reports diagnosed in one run, newest first. */
	max: number;
	/** Report ids that override the pick (each once). */
	reports: string[];
	out: string;
	model: string;
	dry: boolean;
	force: boolean;
	keep: boolean;
	noPr: boolean;
	noEmail: boolean;
}

const VALUED = ["--scan", "--max", "--report", "--out", "--model"];
const SWITCHES = ["--dry", "--force", "--keep", "--no-pr", "--no-email"];

/** The arguments of scripts/report-triage.ts (`bun run reports:triage`), or what is wrong with them. */
export function reportTriageArgs(args: string[]): ReportTriageArgs | { error: string } {
	const values = new Map<string, string>();
	const reports: string[] = [];
	const switches = new Set<string>();
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (VALUED.includes(arg)) {
			const value = args[++i];
			if (value === undefined || value.startsWith("--")) return { error: `${arg} wants a value` };
			if (arg === "--report") {
				if (!isReportId(value))
					return { error: `--report wants a report id, got ${JSON.stringify(value)}` };
				if (!reports.includes(value)) reports.push(value);
			} else values.set(arg, value);
		} else if (SWITCHES.includes(arg)) switches.add(arg);
		else if (arg.startsWith("--"))
			return { error: `Unknown flag ${arg} (known: ${[...VALUED, ...SWITCHES].join(", ")})` };
		else return { error: `Unexpected argument ${arg}` };
	}
	const scan = values.get("--scan");
	if (!scan) return { error: "--scan <scan.json> is required (bun run reports:scan --json …)" };
	const maxRaw = values.get("--max") ?? "5";
	const max = Number(maxRaw);
	if (!/^\d+$/.test(maxRaw) || !Number.isInteger(max) || max < 1)
		return { error: `--max wants a whole number above 0, got ${maxRaw}` };
	return {
		scan,
		max,
		reports,
		out: values.get("--out") ?? ".report-triage",
		model: values.get("--model") ?? "claude-opus-5-5",
		dry: switches.has("--dry"),
		force: switches.has("--force"),
		keep: switches.has("--keep"),
		noPr: switches.has("--no-pr"),
		noEmail: switches.has("--no-email"),
	};
}
