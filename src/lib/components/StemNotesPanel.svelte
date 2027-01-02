<script lang="ts">
	import { STEM_NOTES_MAX } from "#lib/val/SongSchema.js";

	/**
	 * A stem's notes, in a panel of their own (docs/stem-engine.md, "A stem's
	 * details"): they run longer than the row's menu holds. A manual popover,
	 * centered: a click elsewhere must not throw away what was typed; Save,
	 * Cancel and Escape close it. The menu opens it by `open()`, after
	 * closing itself, so the panel is nobody's child in the popover stack.
	 * Who may edit writes and saves; a member who may not reads.
	 */
	let {
		label,
		notes,
		canEdit,
		onsave,
	}: {
		/** The stem's name, for the panel's title. */
		label: string;
		notes: string;
		canEdit: boolean;
		/** Saves the text; true when it was saved, and the panel closes. */
		onsave: (text: string) => Promise<boolean>;
	} = $props();

	let panel = $state<HTMLElement | null>(null);
	/** The notes as typed, taken from the stem's each time the panel opens. */
	let draft = $state("");
	export function open() {
		draft = notes;
		panel?.showPopover();
	}
	const close = () => panel?.hidePopover();
	async function save() {
		if (await onsave(draft)) close();
	}
</script>

<div
	bind:this={panel}
	popover="manual"
	role="dialog"
	aria-label="Notes for {label}"
	tabindex="-1"
	class="fixed inset-0 m-auto h-fit w-[min(34rem,calc(100vw-2rem))] rounded-md border border-current/15 bg-oxford p-4 text-on-dark shadow-xl shadow-black/50"
	onkeydown={(e) => {
		if (e.key === "Escape") close();
	}}
>
	<h3 class="mb-3 text-15px font-700">Notes: {label}</h3>
	{#if canEdit}
		<textarea
			class="field min-h-44 w-full text-sm"
			maxlength={STEM_NOTES_MAX}
			placeholder="How it was recorded, what to fix, anything the band should know about this stem."
			aria-label="Notes for {label}"
			bind:value={draft}
		></textarea>
		<div class="mt-3 flex items-center gap-3">
			<button
				class="button button-xs"
				type="button"
				aria-label="Save notes"
				onclick={() => void save()}
			>
				Save
			</button>
			<button class="link text-sm" type="button" onclick={close}>Cancel</button>
		</div>
	{:else}
		<p class="whitespace-pre-wrap text-sm">{notes}</p>
		<button class="mt-3 link text-sm" type="button" onclick={close}>Close</button>
	{/if}
</div>
