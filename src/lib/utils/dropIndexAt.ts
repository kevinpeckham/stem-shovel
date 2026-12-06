/**
 * Where a dragged row belongs among rows laid out top to bottom: as many
 * places down as there are other rows whose vertical middle the pointer
 * is below. The dragged row's own box does not count, so it trades places
 * with a neighbor only once the pointer is past that neighbor's middle,
 * the same going down as going up (counting its own middle sent a row
 * dragged down one place ahead of the pointer). Takes the rows' boxes
 * and the dragged row's index among them, so every list shares it and a
 * test needs no DOM.
 */
export function dropIndexAt(
	boxes: readonly { top: number; height: number }[],
	y: number,
	dragged: number,
): number {
	let above = 0;
	for (let i = 0; i < boxes.length; i++) {
		const b = boxes[i]!;
		if (i !== dragged && y > b.top + b.height / 2) above++;
	}
	return above;
}
