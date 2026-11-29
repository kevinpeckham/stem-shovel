/**
 * The lines a unified diff adds, without their leading `+`. A `+++ ` line is
 * a file header only right after its `--- ` line; elsewhere it is an added
 * line that begins `++ `, and is kept.
 */
export function patchAddedLines(patch: string): string[] {
	const lines = patch.split(/\r?\n/);
	return lines
		.filter(
			(line, i) =>
				line.startsWith("+") && !(line.startsWith("+++ ") && lines[i - 1]?.startsWith("--- ")),
		)
		.map((line) => line.slice(1));
}
