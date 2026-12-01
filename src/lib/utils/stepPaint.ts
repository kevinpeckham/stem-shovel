import { DRUM_VELOCITY_MAX } from "#lib/constants/drumMachine.js";

/** What the paint reads and sets of a step grid: velocities, 0 for a step that is off. */
export interface StepPaintTarget {
	velocityAt(row: number, step: number): number;
	setCell(row: number, step: number, on: boolean): void;
	setVelocity(row: number, step: number, velocity: number): void;
}

/**
 * The drum machine's paint (DrumMachine.svelte): press a step and it
 * flips at once, and every step the pointer then passes over is set the
 * same way until the lift. A sounding step held for `holdMs` comes back at
 * its next velocity instead (normal, accent, ghost, round the loop), and
 * the paint is off. `cancel` is for a press the browser took back, which
 * is what a finger's scroll of the page is when it starts on a step: every
 * step this press changed is put back at the velocity it had, so scrolling
 * leaves the pattern alone. A hold that has already stepped the velocity
 * is kept.
 */
export function stepPaint(target: StepPaintTarget, holdMs: number) {
	/** What the steps passed over are set to; null when no press is painting. */
	let painting: boolean | null = null;
	let hold: ReturnType<typeof setTimeout> | null = null;
	/** The steps this press changed, with what they were. */
	let changed: { row: number; step: number; was: number }[] = [];

	function set(row: number, step: number): void {
		const was = target.velocityAt(row, step);
		if (painting === null || Boolean(was) === painting) return;
		changed.push({ row, step, was });
		target.setCell(row, step, painting);
	}
	function end(): void {
		painting = null;
		changed = [];
		if (hold) clearTimeout(hold);
		hold = null;
	}
	return {
		press(row: number, step: number): void {
			end();
			const velocity = target.velocityAt(row, step);
			painting = !velocity;
			set(row, step);
			if (!velocity) return;
			hold = setTimeout(() => {
				end();
				target.setVelocity(row, step, (velocity % DRUM_VELOCITY_MAX) + 1);
			}, holdMs);
		},
		/** The pointer is over this step. */
		over: set,
		release: end,
		cancel(): void {
			for (const { row, step, was } of changed.reverse()) target.setVelocity(row, step, was);
			end();
		},
	};
}
