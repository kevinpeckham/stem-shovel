<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import ReportList from "#lib/components/ReportList.svelte";
	import ListControls from "#lib/components/ListControls.svelte";
	import { createListView } from "#lib/state/listView.svelte.js";
	import { pageQuery } from "#lib/utils/pageQuery.js";
	import { reportListConfig } from "#lib/utils/reportListConfig.js";
	import type { PageData } from "./$types";

	let { data } = $props();
	const config = reportListConfig<PageData["reports"][number]>("bug");
	const view = createListView(
		() => config,
		() => data.reports,
		pageQuery(),
	);
</script>

<svelte:head>
	<title>{pageTitle("Bug reports · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading">Bug reports</h1>
	<p class="mt-1 mb-4 text-sm opacity-90">
		What signed-in users sent from the footer's Report a bug, newest first, open ones before closed.
	</p>
	{#if view.total > 0}
		<ListControls {view} label="Search bug reports" noun={["bug report", "bug reports"]} />
	{/if}
	{#if view.rows.length > 0 || view.total === 0}
		<ReportList items={view.rows} />
	{/if}
</section>
