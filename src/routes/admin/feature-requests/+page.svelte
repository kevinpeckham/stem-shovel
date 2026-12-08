<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import ReportList from "#lib/components/ReportList.svelte";
	import ListControls from "#lib/components/ListControls.svelte";
	import { createListView } from "#lib/state/listView.svelte.js";
	import { pageQuery } from "#lib/utils/pageQuery.js";
	import { reportListConfig } from "#lib/utils/reportListConfig.js";
	import type { PageData } from "./$types";

	let { data } = $props();
	const config = reportListConfig<PageData["reports"][number]>("feature");
	const view = createListView(
		() => config,
		() => data.reports,
		pageQuery(),
	);
</script>

<svelte:head>
	<title>{pageTitle("Feature requests · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading">Feature requests</h1>
	<p class="mt-1 mb-4 text-sm opacity-90">
		What signed-in users asked for on the Feature Requests page, newest first, open ones before
		closed. Mark complete emails the requester when they offered an address for that.
	</p>
	{#if view.total > 0}
		<ListControls
			{view}
			label="Search feature requests"
			noun={["feature request", "feature requests"]}
		/>
	{/if}
	{#if view.rows.length > 0 || view.total === 0}
		<ReportList items={view.rows} kind="feature" />
	{/if}
</section>
