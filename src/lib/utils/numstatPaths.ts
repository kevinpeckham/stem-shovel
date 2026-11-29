/**
 * Every path a patch touches, from `git apply --numstat -z <patch>`: one
 * record per file (`added\tdeleted\tpath\0`), a rename's record ending in a
 * tab and followed by its old and new paths. Sorted, each once. This, not
 * the agent's own list, is what the report triage's path rule reads.
 */
export function numstatPaths(numstat: string): string[] {
	const parts = numstat.split("\0");
	const paths = new Set<string>();
	for (let i = 0; i < parts.length; i++) {
		const record = parts[i];
		if (!record) continue;
		const first = record.indexOf("\t");
		const second = first < 0 ? -1 : record.indexOf("\t", first + 1);
		if (second < 0) continue;
		const path = record.slice(second + 1);
		if (path) paths.add(path);
		else {
			// A rename or copy: the old and the new path follow as fields of their own.
			if (parts[i + 1]) paths.add(parts[i + 1]);
			if (parts[i + 2]) paths.add(parts[i + 2]);
			i += 2;
		}
	}
	return [...paths].sort();
}
