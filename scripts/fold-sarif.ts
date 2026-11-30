// Folds Fallow's SARIF into one run and leaves out results code scanning would refuse
// (src/lib/utils/foldSarifRuns.ts), in place: `bun scripts/fold-sarif.ts fallow.sarif`.
// The Fallow workflow runs it between the audit and the upload.
import { readFileSync, writeFileSync } from "node:fs";
import { foldSarifRuns } from "../src/lib/utils/foldSarifRuns";

const file = process.argv[2];
if (!file) {
	console.error("usage: bun scripts/fold-sarif.ts <file.sarif>");
	process.exit(2);
}
const { sarif, dropped } = foldSarifRuns(JSON.parse(readFileSync(file, "utf8")));
writeFileSync(file, JSON.stringify(sarif));
const left = Object.entries(dropped)
	.map(([rule, n]) => `${n} ${rule}`)
	.join(", ");
console.log(
	`fallow: ${sarif.runs[0]?.results.length ?? 0} finding(s) in one run` +
		(left ? `; left out, having no file location: ${left}` : ""),
);
