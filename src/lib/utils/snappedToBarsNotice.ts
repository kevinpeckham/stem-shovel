/**
 * What "Snap to bars" says once it has moved `moved` rows in an editor
 * (utils/snapRowsToBars.ts): how many, and that they are not saved until
 * the editor's own button is pressed. `what` names one row ("start",
 * "key change"); `save` is that button's label.
 */
export function snappedToBarsNotice(moved: number, what: string, save: string): string {
	return moved === 1
		? `1 ${what} moved onto its bar line. ${save} to keep it.`
		: `${moved} ${what}s moved onto their bar lines. ${save} to keep them.`;
}
