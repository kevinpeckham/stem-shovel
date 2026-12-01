import { TRIAGE_CLOSE_STATUSES, type TriageCloseStatus } from "../val/TriageCloseSchema";
import { isReportId } from "./isReportId";

export interface ReportCloseArgs {
	ids: string[];
	status: TriageCloseStatus;
	/** Print what would be closed; send nothing. */
	dry: boolean;
}

const isStatus = (s: string | undefined): s is TriageCloseStatus =>
	TRIAGE_CLOSE_STATUSES.includes(s as TriageCloseStatus);

/** The arguments of scripts/report-close.ts (`bun run reports:close <id…> [--status complete|closed] [--dry]`), or what is wrong with them. */
export function reportCloseArgs(args: string[]): ReportCloseArgs | { error: string } {
	const ids: string[] = [];
	let status: TriageCloseStatus = "complete";
	let dry = false;
	for (let i = 0; i < args.length; i++) {
		const arg = args[i]!;
		if (arg === "--dry") dry = true;
		else if (arg === "--status") {
			const value = args[++i];
			if (!isStatus(value))
				return {
					error: `--status wants ${TRIAGE_CLOSE_STATUSES.join(" or ")}, got ${value ?? "nothing"}`,
				};
			status = value;
		} else if (arg.startsWith("--")) return { error: `Unknown flag ${arg}` };
		else if (!isReportId(arg)) return { error: `Not a report id: ${JSON.stringify(arg)}` };
		else if (!ids.includes(arg)) ids.push(arg);
	}
	if (ids.length === 0) return { error: "Name at least one report id" };
	return { ids, status, dry };
}
