<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import {
		clearHomeBeat,
		makeHomeStudioSong,
		setFeaturedSong,
		setHomeStudioSong,
	} from "#lib/remote/admin.remote.js";
	import { invalidateAll } from "$app/navigation";
	import { errorMessage } from "#lib/utils/errorMessage.js";
	import { DRUM_KITS } from "#lib/constants/drumMachine.js";
	import { refreshAll } from "$app/navigation";
	import { notify } from "#lib/state/notifications.svelte.js";

	let { data } = $props();
	let chosen = $derived(data.featuredId);
	/** The Dawn demo (docs/multitrack-recorder.md, "The home demo"). */
	let dawnBusy = $state(false);
	async function makeDawnDemo() {
		dawnBusy = true;
		try {
			const made = await makeHomeStudioSong({});
			notify(`The featured song's ${made.tracks} stems are the Dawn demo`);
			await invalidateAll();
		} catch (e) {
			notify(`Could not make the demo: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			dawnBusy = false;
		}
	}
	async function chooseDawnDemo(ideaId: string) {
		try {
			await setHomeStudioSong({ ideaId });
			notify(ideaId ? "Dawn demo saved" : "Dawn demo cleared");
			await invalidateAll();
		} catch (e) {
			notify(`Could not save: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	let beatKit = $derived(
		DRUM_KITS.find((k) => k.id === data.homeBeat?.kit)?.label ?? data.homeBeat?.kit,
	);
</script>

<svelte:head>
	<title>{pageTitle("Home page · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading">Home page</h1>
	<p class="mt-2 mb-8 text-sm opacity-90">
		The front page demos one song: its player with the downloads, and its chart, lyrics, notes and
		comments. Any public song with stems can be featured; when none is chosen, or the chosen one
		goes private, it falls back to <code>{data.defaultPath}</code>. The page's words (the headline,
		each feature's text and the questions) are edited on the page itself: its Edit button, or
		<a class="link" href="/docs/home-page/edit">edit them here</a>.
	</p>
	{#if data.songs.length === 0}
		<p class="mt-4 text-dim">No public songs with stems yet.</p>
	{:else}
		<form
			class="mt-4"
			{...setFeaturedSong.enhance(async ({ submit }) => {
				await submit();
				if (setFeaturedSong.result?.saved) notify("Featured song saved");
			})}
		>
			<ul class="surface divide-y divide-white/10 text-15px">
				{#each data.songs as s (s.id)}
					<li>
						<label class="flex cursor-pointer items-center gap-3 px-5 py-3 hover:bg-white/5">
							<input
								{...setFeaturedSong.fields.songId.as("radio", s.id)}
								checked={s.id === chosen}
								onchange={() => (chosen = s.id)}
							/>
							<span class="grow">
								{s.title}
								<span class="text-13px text-dim">
									· v{s.version} · {s.stems}
									{s.stems === 1 ? "stem" : "stems"} · {s.project} · {s.account}
								</span>
							</span>
							<a class="text-13px link-dim" href={s.path}>Open</a>
						</label>
					</li>
				{/each}
			</ul>
			{#each setFeaturedSong.fields.allIssues() ?? [] as issue (issue.message)}
				<p class="mt-2 text-sm text-red-400">{issue.message}</p>
			{/each}
			<div class="mt-4">
				<button class="button-accent" disabled={!!setFeaturedSong.pending || !chosen}>
					{setFeaturedSong.pending ? "Saving…" : "Feature this song"}
				</button>
			</div>
		</form>
	{/if}
</section>

<section class="mt-10">
	<h2 class="heading-2">Drum machine demo</h2>
	<p class="mt-2 mb-8 text-sm opacity-90">
		The front page's drum machine opens with a starting beat for a first-time visitor (a browser
		that remembers a beat keeps its own). To choose it, build or load the beat in the demo on the
		home page and pick <em>Use as the home page beat</em> from its ⋯ menu.
	</p>
	{#if data.homeBeat}
		<p class="mt-4 text-15px">
			Chosen: {data.homeBeat.bpm} bpm · {beatKit} · {data.homeBeat.patterns.length}
			{data.homeBeat.patterns.length === 1 ? "pattern" : "patterns"} · {data.homeBeat.patterns[0]
				?.meter}
		</p>
		<form
			class="mt-4"
			{...clearHomeBeat.enhance(async ({ submit }) => {
				await submit();
				if (clearHomeBeat.result?.cleared) {
					notify("Back to the built-in beat");
					await refreshAll();
				}
			})}
		>
			<button class="button" disabled={!!clearHomeBeat.pending}>
				{clearHomeBeat.pending ? "Clearing…" : "Back to the built-in beat"}
			</button>
		</form>
	{:else}
		<p class="mt-4 text-dim">None chosen: the built-in starting beat.</p>
	{/if}
</section>

<section class="mt-10 max-w-article">
	<h2 class="heading-2">Dawn demo</h2>
	<p class="text-sm text-dim">
		The Dawn song the home page shows after the Idea Recorder, in the real engine. With none chosen
		it plays the featured song's stems straight from the song; choose one to show an arrangement of
		your own instead. Visitors play it; nothing they do is saved.
	</p>
	<p class="mt-3 text-15px">
		{#if data.studioDemo}
			Chosen: <strong>{data.studioDemo.title}</strong>
			<a class="ml-2 text-13px link-dim" href="/multitrack-recorder?song={data.studioDemo.id}"
				>Open in Dawn</a
			>
		{:else}
			None chosen: the home page plays the featured song's stems straight from the song.
		{/if}
	</p>
	<div class="mt-4 flex flex-wrap items-center gap-3">
		<button
			class="button-accent"
			type="button"
			disabled={dawnBusy}
			onclick={() => void makeDawnDemo()}
		>
			{dawnBusy ? "Loading the stems…" : "Make it from the featured song"}
		</button>
		{#if data.studioSongs.length}
			<label class="flex items-center gap-2 text-sm">
				<span class="text-dim whitespace-nowrap">Or one of yours</span>
				<select
					class="field"
					aria-label="Dawn song for the home demo"
					value={data.studioDemo?.id ?? ""}
					onchange={(e) => void chooseDawnDemo(e.currentTarget.value)}
				>
					<option value="">None</option>
					{#each data.studioSongs as s (s.id)}
						<option value={s.id}
							>{s.title} · {s.tracks} {s.tracks === 1 ? "track" : "tracks"}</option
						>
					{/each}
				</select>
			</label>
		{/if}
	</div>
</section>
