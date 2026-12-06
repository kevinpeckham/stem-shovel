<script lang="ts">
	import { addEventSet, reorderEventSets } from "#lib/remote/events.remote.js";
	import type { EventSetRow } from "#lib/server/data.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import { dropIndexAt } from "#lib/utils/dropIndexAt.js";
	import { followPointer } from "#lib/utils/followPointer.js";
	import { errorMessage } from "#lib/utils/errorMessage.js";
	import { moveId } from "#lib/utils/moveId.js";
	import { reorderById } from "#lib/utils/reorderById.js";
	import SetAttach from "./EventSetAttach.svelte";
	import SetRow from "./EventSetRow.svelte";

	/**
	 * An event's set lists (docs/band-plan.md, "Event"): the set lists attached in
	 * order, each numbered with a label ("Set 1", "Encore") saved on change,
	 * its editor and show view linked, and Remove; the order changed by
	 * dragging the grip (pointer events, so touch works), its arrow keys or
	 * the up and down buttons, saved once the move is done. Under them a
	 * picker: choosing a set list attaches it as the next set at once, and
	 * the picker returns to its prompt. The rows are local state kept from
	 * what each command returns.
	 */
	interface Props {
		sets: EventSetRow[];
		eventId: string;
		accountSlug: string;
		choices: { id: string; title: string; itemCount: number }[];
		canEdit: boolean;
	}
	let { sets = $bindable(), eventId, accountSlug, choices, canEdit }: Props = $props();

	const ids = () => sets.map((s) => s.id);
	let dragging = $state<string | null>(null);
	let orderAtStart: string[] = [];
	let picked = $state("");
	let adding = $state(false);

	function moveTo(id: string, index: number) {
		sets = reorderById(sets, moveId(ids(), id, index));
	}
	async function commit() {
		const now = ids();
		if (!now.some((id, i) => id !== orderAtStart[i])) return;
		try {
			await reorderEventSets({ eventId, ids: now });
			notify("Order saved");
		} catch (e) {
			sets = reorderById(sets, orderAtStart);
			notify(`Could not save the order: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	function step(row: EventSetRow, by: number) {
		orderAtStart = ids();
		moveTo(row.id, orderAtStart.indexOf(row.id) + by);
		void commit();
	}
	function gripDown(e: PointerEvent, row: EventSetRow) {
		if (e.button !== 0) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragging = row.id;
		orderAtStart = ids();
		// From the window: the dragged row is itself moved in the page as rows trade places, which takes the grip's capture.
		const list = (e.currentTarget as HTMLElement).closest("ol");
		followPointer(e.pointerId, { move: (move) => gripMove(move, row, list), end: gripUp });
	}
	function gripMove(e: PointerEvent, row: EventSetRow, list: HTMLElement | null) {
		if (dragging !== row.id || !list) return;
		const boxes = [...list.querySelectorAll<HTMLElement>("[data-event-set]")].map((el) =>
			el.getBoundingClientRect(),
		);
		const from = ids().indexOf(row.id);
		const index = dropIndexAt(boxes, e.clientY, from);
		if (from !== index) moveTo(row.id, index);
	}
	function gripUp() {
		if (!dragging) return;
		dragging = null;
		void commit();
	}
	function gripKey(e: KeyboardEvent, row: EventSetRow) {
		if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
		e.preventDefault();
		step(row, e.key === "ArrowUp" ? -1 : 1);
	}

	const rowClass = (id: string) => (dragging === id ? "opacity-50" : "");
	const gripClass = (id: string) => (dragging === id ? "cursor-grabbing opacity-100" : "");
	function replace(saved: EventSetRow) {
		sets = sets.map((s) => (s.id === saved.id ? saved : s));
	}
	/** Attaches the chosen set list, then returns the picker to its prompt either way. */
	async function attach(setListId: string) {
		if (!setListId || adding) return;
		adding = true;
		try {
			sets = [...sets, await addEventSet({ eventId, setListId })];
		} catch (e) {
			notify(`Could not attach the set list: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			adding = false;
			picked = "";
		}
	}
</script>

{#if sets.length === 0}
	{#if !(canEdit && choices.length === 0)}
		<p class="text-14px text-dim">No set lists yet.</p>
	{/if}
{:else}
	<ol class="grid gap-2 {dragging ? 'select-none' : ''}" aria-label="Set lists">
		{#each sets as row, i (row.id)}
			<li class="surface flex items-center gap-2 px-2 py-2 {rowClass(row.id)}" data-event-set>
				<SetRow
					{row}
					index={i}
					count={sets.length}
					{accountSlug}
					{canEdit}
					onmove={(by) => step(row, by)}
					onchanged={replace}
					onremoved={() => (sets = sets.filter((s) => s.id !== row.id))}
				>
					{#snippet grip()}
						<button
							class="shrink-0 cursor-grab touch-none rounded px-0.5 py-2 opacity-50 hover-opacity-100 focus-visible-opacity-100 {gripClass(
								row.id,
							)}"
							type="button"
							aria-label="Move {row.title}"
							title="Drag to reorder, or use the arrow keys"
							onpointerdown={(e) => gripDown(e, row)}
							onkeydown={(e) => gripKey(e, row)}
						>
							<span class="i-ph-dots-six-vertical block text-18px" aria-hidden="true"></span>
						</button>
					{/snippet}
				</SetRow>
			</li>
		{/each}
	</ol>
{/if}

{#if canEdit}
	<SetAttach {accountSlug} {choices} {adding} bind:picked onchoose={attach} />
{/if}
