/**
 * The line beside "Snap to bars" in the song settings' editors: how many
 * of an editor's rows sit a fraction of a beat off a bar line
 * (utils/snapRowsToBars.ts counts them). `what` names one row ("start",
 * "key change").
 */
export function offBarLine(count: number, what: string): string {
	return count === 1
		? `1 ${what} sits a fraction of a beat off its bar line.`
		: `${count} ${what}s sit a fraction of a beat off their bar lines.`;
}
