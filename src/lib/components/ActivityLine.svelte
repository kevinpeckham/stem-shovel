<script lang="ts">
	import { ACTIVITY_GROUPS, type ActivityGroup } from "#lib/constants/activity.js";
	import { plural } from "#lib/utils/plural.js";

	/** The total and each activity group's count in one line, at the top of the admin's Accounts and Users, with the way to the full numbers. */
	interface Props {
		/** Null activity (the Screenshot Bot) is not counted. */
		rows: readonly { activity: ActivityGroup | null }[];
		/** What a row is, one and many (["account", "accounts"]). */
		noun: [string, string];
	}
	let { rows, noun }: Props = $props();

	const total = $derived(rows.filter((r) => r.activity !== null).length);
	const counts = $derived(
		ACTIVITY_GROUPS.map(
			(g) => `${rows.filter((r) => r.activity === g.value).length} ${g.label.toLowerCase()}`,
		).join(" · "),
	);
</script>

<p class="mb-6 text-15px">
	<strong>{plural(total, noun[0], noun[1])}</strong>
	<span class="text-dim">· {counts}</span>
	<a class="link ml-2" href="/admin/analytics">Analytics</a>
</p>
