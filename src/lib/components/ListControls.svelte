<script lang="ts" generics="T">
	import type { ListView } from "#lib/state/listView.svelte.js";
	import SearchBox from "./SearchBox.svelte";

	/**
	 * A list's controls in one row (the admin's lists): a search box, the
	 * sorts in a menu, then each filter as a row of buttons with All first
	 * (quiet while it is on, so only a filter that narrows the list is lit),
	 * and under them, once anything is asked, how many rows are left and a
	 * Clear ("Nothing matches." when none are: the page then draws no
	 * list). The view (state/listView.svelte.ts) holds what was asked and
	 * the rows it leaves; the page draws those.
	 */
	interface Props {
		view: ListView<T>;
		/** The search box's name ("Search accounts"). */
		label: string;
		placeholder?: string;
		/** What a row is, one and many (["account", "accounts"]), for the count. */
		noun: [string, string];
	}
	let { view, label, placeholder = "Search", noun }: Props = $props();

	/** A filter button's look: lit when it narrows the list, quiet for All while it is on. */
	const pill = (on: boolean, quiet = false) =>
		on ? (quiet ? "tab bg-white/10" : "tab-active") : "tab-idle";
	const counted = $derived(view.total === 1 ? noun[0] : noun[1]);
	const nothing = $derived(view.active && view.rows.length === 0);
</script>

<div class="mb-6 flex flex-col gap-2" data-list-controls>
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<SearchBox bind:value={() => view.search, (v) => (view.search = v)} {label} {placeholder} />
		{#if view.config.sorts.length > 1}
			<label class="flex items-center gap-2 text-13px">
				<span class="text-dim">Sort</span>
				<select
					class="field w-auto py-1 text-13px"
					value={view.sort}
					onchange={(e) => (view.sort = e.currentTarget.value)}
				>
					{#each view.config.sorts as s (s.id)}
						<option value={s.id}>{s.label}</option>
					{/each}
				</select>
			</label>
		{/if}
		{#each view.config.filters as f (f.id)}
			{@const chosen = view.filter(f.id)}
			<div class="flex items-center gap-2 text-13px" role="group" aria-label={f.label}>
				<span class="text-dim" aria-hidden="true">{f.label}</span>
				<span class="flex flex-wrap overflow-hidden rounded border border-white/15">
					<button
						type="button"
						class={pill(chosen === "", true)}
						aria-pressed={chosen === ""}
						onclick={() => view.setFilter(f.id, "")}
					>
						All
					</button>
					{#each f.options as o (o.value)}
						<button
							type="button"
							class={pill(chosen === o.value)}
							aria-pressed={chosen === o.value}
							onclick={() => view.setFilter(f.id, o.value)}
						>
							{o.label}
						</button>
					{/each}
				</span>
			</div>
		{/each}
	</div>
	{#if view.active}
		<p class="text-13px text-dim" role="status">
			{view.rows.length} of {view.total}
			{counted}
			<button type="button" class="link ml-2" onclick={() => view.clear()}>Clear</button>
		</p>
	{/if}
	{#if nothing}
		<p class="text-dim">Nothing matches.</p>
	{/if}
</div>
