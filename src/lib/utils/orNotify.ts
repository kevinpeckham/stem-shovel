import { notify } from "#lib/state/notifications.svelte.js";
import { errorMessage } from "./errorMessage.js";

/**
 * For a press nobody awaits (`onclick={() => orNotify(engine.play())}`):
 * the work's failure becomes an error notification in the error's own
 * words, where `void work` would leave an unhandled rejection and the
 * person with a button that did nothing.
 */
export function orNotify(work: Promise<unknown>): void {
	void work.catch((e: unknown) => notify(errorMessage(e), { kind: "error" }));
}
