<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import { slugify } from "#lib/utils/slugify.js";

	/**
	 * What Stem Shovel is made of, for the curious and for anyone who wants
	 * to run their own copy. Kept to what the app actually depends on
	 * (package.json, docs/environment.md); update it when the stack changes.
	 */
	const GROUPS: {
		title: string;
		blurb: string;
		items: { name: string; url: string; what: string }[];
	}[] = [
		{
			title: "The app",
			blurb: "A web app, so it runs in the browser you already have.",
			items: [
				{
					name: "SvelteKit",
					url: "https://svelte.dev/docs/kit",
					what: "The framework: pages, routing and the server in one place.",
				},
				{
					name: "Svelte 5",
					url: "https://svelte.dev",
					what: "The user interface, compiled to small, fast code.",
				},
				{
					name: "TypeScript",
					url: "https://www.typescriptlang.org",
					what: "Every line is typed, front and back.",
				},
				{
					name: "Vite+",
					url: "https://viteplus.dev",
					what: "Builds, tests, linting and formatting from one tool.",
				},
				{
					name: "UnoCSS",
					url: "https://unocss.dev",
					what: "Utility styling, generated only for what the pages use.",
				},
				{ name: "Phosphor Icons", url: "https://phosphoricons.com", what: "The icon set." },
				{
					name: "Noto Sans and Noto Serif",
					url: "https://fonts.google.com/noto",
					what: "The typefaces, chosen to read well at small sizes, served from the site itself (no third party, no tracking).",
				},
			],
		},
		{
			title: "Sound",
			blurb:
				"Playback, recording, the instruments and Dawn happen in the browser; conversion happens on the server.",
			items: [
				{
					name: "Web Audio API",
					url: "https://developer.mozilla.org/docs/Web/API/Web_Audio_API",
					what: "Plays every stem in sync from one clock, with the faders, mute and solo; the piano, drum machine, chord player, looper and Dawn's tracks and effects are built on it too.",
				},
				{
					name: "MediaRecorder",
					url: "https://developer.mozilla.org/docs/Web/API/MediaRecorder",
					what: "Records ideas and demos straight from the microphone.",
				},
				{
					name: "AudioWorklet",
					url: "https://developer.mozilla.org/docs/Web/API/AudioWorklet",
					what: "Captures the looper's loops and Dawn's takes sample by sample, lossless and lined up with the measured latency.",
				},
				{
					name: "WebCodecs",
					url: "https://developer.mozilla.org/docs/Web/API/WebCodecs_API",
					what: "Decodes the streamed stems with the browser's own AAC decoder, a few seconds ahead of the playhead, so a long song starts at once.",
				},
				{
					name: "mediabunny and LAME",
					url: "https://mediabunny.dev",
					what: "Reads each stem's rendition by byte range for streaming, and writes the MP3 exports in the browser with the LAME encoder compiled to WebAssembly.",
				},
				{
					name: "Screen Wake Lock API",
					url: "https://developer.mozilla.org/docs/Web/API/Screen_Wake_Lock_API",
					what: "Keeps a phone's screen on while a session or a demo is recording.",
				},
				{
					name: "Web MIDI API",
					url: "https://developer.mozilla.org/docs/Web/API/Web_MIDI_API",
					what: "Lets a MIDI keyboard or pad play the piano, the chord player and the drum machine, and record into Dawn's MIDI tracks.",
				},
				{
					name: "FFmpeg",
					url: "https://ffmpeg.org",
					what: "Makes the streaming renditions, the mixes and the downloads.",
				},
				{
					name: "Groovie's samples",
					url: "https://github.com/maximecb/groovie",
					what: "The drum machine's Acoustic and Room kits: public-domain (CC0) one-shots from Maxime Chevalier-Boisvert's beat sequencer.",
				},
				{
					name: "Salamander Grand Piano",
					url: "https://github.com/sfzinstruments/SalamanderGrandPiano",
					what: "The piano's Grand Piano: Alexander Holm's recordings of a Yamaha C5, CC BY 3.0, in the mp3 subset Tone.js publishes.",
				},
				{
					name: "Finger Bass YR",
					url: "https://github.com/freepats/electric-bass-YR",
					what: "The piano's Electric Bass: Andrea Biasior's recordings of a Yamaha RBX for the FreePats project, CC0 public domain, twelve notes shifted by octaves.",
				},
				{
					name: "Spanish classical guitar",
					url: "https://github.com/freepats/spanish-classical-guitar",
					what: "The piano's Acoustic Guitar: Roberto's 2008 recordings of a Spanish classical guitar for the FreePats project, CC0 public domain, forty-eight notes.",
				},
				{
					name: "FreePats Electric Guitar FSBS (direct)",
					url: "https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html",
					what: "The piano's Electric Guitar (direct): a Fender's raw bridge-pickup signal recorded through an instrument input for the FreePats project, CC0 public domain, nineteen notes; the Practice Amp's demo instrument.",
				},
				{
					name: "Jester's Brutal and Emerald Packs",
					url: "https://jester-dyne-productions.com",
					what: "The Practice Amp's captured guitar cabinets: Bastian Karschewski's impulse responses of a Marshall 1960AX with Greenbacks and a 4×12 with Vintage 30, Rockdriver Jr and DV-77 speakers, CC0 public domain. The amp's own cabinets are synthesized.",
				},
				{
					name: "Fifths, the chord player",
					url: "https://github.com/kevinpeckham/chord-player",
					what: "The Chord Player's circle of fifths grew out of Kevin's earlier instrument, itself inspired by Quinn Raymond's Q-RAY chord player, with the circle's SVG after Eric Coleman and Håken Lid.",
				},
				{
					name: "Basic Pitch",
					url: "https://github.com/spotify/basic-pitch",
					what: "Spotify's open-source model that turns a recorded idea into notes.",
				},
				{ name: "TensorFlow.js", url: "https://www.tensorflow.org/js", what: "Runs that model." },
				{
					name: "Verovio",
					url: "https://www.verovio.org",
					what: "Engraves transcribed notes as sheet music for the notation PDF.",
				},
				{
					name: "Our own code",
					url: "https://github.com/kevinpeckham/stem-shovel",
					what: "Tempo, key and time signature from the stems, the tuner's pitch detection, the synth voices and the electronic drum kit, the effects, the MIDI files Dawn reads and writes, and the DAWproject, Reaper, Ableton Live and Sandyne project files the converter and Dawn read and write, all written for Stem Shovel.",
				},
			],
		},
		{
			title: "Data and files",
			blurb: "Where songs, stems and settings live.",
			items: [
				{ name: "Turso", url: "https://turso.tech", what: "The database (SQLite, hosted)." },
				{
					name: "Drizzle",
					url: "https://orm.drizzle.team",
					what: "How the app talks to it, with migrations kept in the repository.",
				},
				{
					name: "Vercel Blob",
					url: "https://vercel.com/storage/blob",
					what: "Stores the audio files, private ones behind signed access.",
				},
				{
					name: "Upstash Redis",
					url: "https://upstash.com",
					what: "Rate limits and short-lived state.",
				},
				{
					name: "IndexedDB",
					url: "https://developer.mozilla.org/docs/Web/API/IndexedDB_API",
					what: "Keeps the looper's loop and the Idea Recorder's and Dawn's takes in your browser while they wait to upload, so a dropped connection loses nothing.",
				},
				{
					name: "fflate and client-zip",
					url: "https://github.com/101arrowz/fflate",
					what: "Zip the stems and the MP3s for a download and open DAWproject and MusicXML archives, in the browser.",
				},
				{
					name: "Origin Private File System",
					url: "https://developer.mozilla.org/docs/Web/API/File_System_API/Origin_private_file_system",
					what: "Keeps Dawn's decoded recordings on disk in your browser, through a worker, so a long session streams from there instead of filling memory.",
				},
				{
					name: "Cache Storage",
					url: "https://developer.mozilla.org/docs/Web/API/Cache",
					what: "Keeps the piano's samples in your browser after the first load, so the next visit plays at once.",
				},
				{
					name: "Valibot",
					url: "https://valibot.dev",
					what: "Checks every form and request before it touches the database.",
				},
			],
		},
		{
			title: "Accounts and mail",
			blurb: "Signing in, staying safe and hearing from us.",
			items: [
				{
					name: "Better Auth",
					url: "https://www.better-auth.com",
					what: "Accounts, sessions, two-factor sign-in and passkeys.",
				},
				{
					name: "Resend",
					url: "https://resend.com",
					what: "Sends the invitations, verification and notification email.",
				},
				{
					name: "node-qrcode",
					url: "https://github.com/soldair/node-qrcode",
					what: "Draws the code an authenticator app scans when two-factor sign-in is set up.",
				},
			],
		},
		{
			title: "Writing",
			blurb: "Charts, lyrics, notes, the docs and this blog.",
			items: [
				{
					name: "woof-editor",
					url: "https://github.com/kevinpeckham/woof-editor",
					what: "The markdown editor, built by Lightning Jar.",
				},
				{
					name: "barkdown and marked",
					url: "https://marked.js.org",
					what: "Turn markdown into pages, with footnotes.",
				},
				{
					name: "DOMPurify",
					url: "https://github.com/cure53/DOMPurify",
					what: "Cleans anything rendered from user text, with parse5 reading the HTML on the server.",
				},
				{
					name: "PDFKit and pdf-lib",
					url: "https://pdfkit.org",
					what: "Make the PDFs: charts, notes and sheet music, Verovio's pages placed through svg-to-pdfkit.",
				},
				{
					name: "PDF.js",
					url: "https://mozilla.github.io/pdf.js",
					what: "Draws the first page of an attached PDF as its thumbnail.",
				},
			],
		},
		{
			title: "Optional AI",
			blurb:
				"The song analysis asks a model only when an account turns that on; the beat and chord generators ask one when you ask them. Never your recordings without asking.",
			items: [
				{
					name: "Vercel AI Gateway and the AI SDK",
					url: "https://vercel.com/ai-gateway",
					what: "One door to the models, so no key of ours sits with any one provider.",
				},
				{
					name: "Gemini, Claude and Kimi",
					url: "https://vercel.com/ai-gateway",
					what: "Gemini listens to a close-call time signature, Claude reads transcribed notes, and Kimi turns a line of text into a beat or a chord progression.",
				},
			],
		},
		{
			title: "Running it",
			blurb: "Hosting, secrets, monitoring and the checks every change passes.",
			items: [
				{
					name: "Vercel",
					url: "https://vercel.com",
					what: "Hosts the app, its background jobs and the daily digest, with its firewall in front.",
				},
				{
					name: "Bun",
					url: "https://bun.sh",
					what: "Installs the packages and runs the scripts and tests; on Vercel the app itself runs on Node.",
				},
				{
					name: "1Password and varlock",
					url: "https://varlock.dev",
					what: "Every secret lives in 1Password and is loaded at build and run time; none in files.",
				},
				{ name: "Sentry", url: "https://sentry.io", what: "Tells us when something breaks." },
				{
					name: "Vercel Analytics and Speed Insights",
					url: "https://vercel.com/analytics",
					what: "Page counts and speed, without cookies.",
				},
				{
					name: "GitHub Actions, Vitest and Playwright",
					url: "https://github.com/kevinpeckham/stem-shovel/actions",
					what: "Tests, type checks, lint, spelling (cspell), dead-code and house-rule checks (Fallow), secret scanning (gitleaks) and CodeQL on every change, and a review by a person on every pull request.",
				},
				{
					name: "Swamp",
					url: "https://swamp-club.com",
					what: "Runs the site's own audits, every page's reachability and indexability, as one repeatable workflow against a stage, and keeps each run's results to compare.",
				},
			],
		},
	];
</script>

<svelte:head>
	<title>{pageTitle("Built with")}</title>
	<meta
		name="description"
		content="What Stem Shovel is made of: SvelteKit and Svelte 5, the Web Audio and Web MIDI APIs, FFmpeg, Verovio, Turso and Drizzle, Vercel Blob, Better Auth, Resend and Vercel, all open source where it can be."
	/>
</svelte:head>

<main class="page">
	<header class="max-w-article mb-2">
		<h1 class="heading-2">Built with</h1>
		<p class="opacity-90 text-balance">
			Stem Shovel is open source and made mostly of other open-source work. This is the list, for
			the curious and for anyone who wants to run their own copy. The code is on
			<a class="link-dim" href="https://github.com/kevinpeckham/stem-shovel">GitHub</a>.
		</p>
	</header>

	<div class="grid gap-8 max-w-4xl">
		{#each GROUPS as group (group.title)}
			<!-- A slug, since an id cannot hold a space and aria-labelledby reads one as two ids. -->
			{@const headingId = `built-${slugify(group.title)}`}
			<section aria-labelledby={headingId}>
				<h2 id={headingId} class="marketing-section-heading mb-1">{group.title}</h2>
				<p class="mb-3 text-sm opacity-80">{group.blurb}</p>
				<ul class="grid gap-2 sm:grid-cols-2">
					{#each group.items as item (item.name)}
						<li class="marketing-box pb-3">
							<a
								class="font-600 text-white hover:text-accent hover:underline underline-offset-4"
								href={item.url}
								rel="noopener"
							>
								{item.name}
							</a>
							<p class="mt-1 text-sm opacity-80">{item.what}</p>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>

	<p class="max-w-article text-13px text-dim">
		Built by <a class="link-dim" href="https://www.lightningjar.com">Lightning Jar</a>, a small web
		studio, as a side project for its own bands.
	</p>
</main>
