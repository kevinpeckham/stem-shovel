import extractorSvelte from "@unocss/extractor-svelte";
import presetWind4 from "@unocss/preset-wind4";
import { defineConfig, presetIcons, transformerDirectives, transformerVariantGroup } from "unocss";

/**
 * Mirrors lightningjar.com's uno.config (lightning-jar/lj-website) so the
 * app shares its look: wind4 + reset, self-hosted web fonts (static/fonts),
 * the same palette and shortcuts. On top of that, the
 * app's semantic colour tokens; the waveform canvas reads its colour from the
 * element (a `text-*` utility), so nothing imports the palette.
 */
export default defineConfig({
	extractors: [extractorSvelte()],
	preflights: [
		{
			// Self-hosted web fonts (static/fonts, OFL): Noto Sans 400/600/700 and
			// Noto Serif 400 regular and italic (barmark's `###` note lines are
			// italic), latin and latin-ext. They came from presetWebFonts' bunny
			// provider, which fetches bunny's CSS API when the config loads; on
			// 2026-11-05 that API began answering with cdn.jsdelivr.net URLs, which
			// the CSP's font-src blocked, and the live site fell back to system
			// fonts (FINDINGS.md). Serving them from 'self' also removes the fetch
			// that CI's test job had to skip. Keep the filenames in sync with the
			// preloads in src/app.html. The mono stack is the system's: "Noto
			// Mono" was never a face the provider had.
			layer: "preflights",
			getCSS: () =>
				[
					'@font-face{font-family:"Noto Sans";font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/noto-sans-latin-400-normal.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}',
					'@font-face{font-family:"Noto Sans";font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/noto-sans-latin-ext-400-normal.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}',
					'@font-face{font-family:"Noto Sans";font-style:normal;font-weight:600;font-display:swap;src:url(/fonts/noto-sans-latin-600-normal.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}',
					'@font-face{font-family:"Noto Sans";font-style:normal;font-weight:600;font-display:swap;src:url(/fonts/noto-sans-latin-ext-600-normal.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}',
					'@font-face{font-family:"Noto Sans";font-style:normal;font-weight:700;font-display:swap;src:url(/fonts/noto-sans-latin-700-normal.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}',
					'@font-face{font-family:"Noto Sans";font-style:normal;font-weight:700;font-display:swap;src:url(/fonts/noto-sans-latin-ext-700-normal.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}',
					'@font-face{font-family:"Noto Serif";font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/noto-serif-latin-400-normal.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}',
					'@font-face{font-family:"Noto Serif";font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/noto-serif-latin-ext-400-normal.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}',
					'@font-face{font-family:"Noto Serif";font-style:italic;font-weight:400;font-display:swap;src:url(/fonts/noto-serif-latin-400-italic.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}',
					'@font-face{font-family:"Noto Serif";font-style:italic;font-weight:400;font-display:swap;src:url(/fonts/noto-serif-latin-ext-400-italic.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}',
				].join("\n"),
		},
	],
	presets: [
		presetWind4({ preflights: { reset: true } }),
		// Phosphor icons as classes (`i-ph-play-fill`), as in replicator
		presetIcons({
			warn: true,
		}),
	],
	theme: {
		// `media-touch:` for a finger: larger targets on the controls a mouse hits easily at their small size.
		media: { touch: "(pointer: coarse)" },
		// `font` is the wind4 theme key (fontFamily is ignored by presetWind4);
		// the stacks presetWebFonts used to emit, the web fonts declared in the
		// preflight above.
		font: {
			sans: '"Noto Sans",ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol","Noto Color Emoji"',
			serif: '"Noto Serif",ui-serif,Georgia,Cambria,"Times New Roman",Times,serif',
			mono: 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace',
		},
		colors: {
			accent: "#ebf92f",
			"accent-1": "#ebf92f",
			"accent-2": "var(--colors-blue-300)",
			"device-button-face": "var(--colors-slate-800)",
			"device-button-face-lighter": "var(--colors-slate-700)",
			"device-button-face-darker": "var(--colors-slate-900)",
			"on-accent": "oklch(0.115 0.048 259.91)", // foreground color when bg is accent
			light: "oklch(93.2% 0.032 255.585)",
			oxford: {
				50: "oklch(0.95 0.048 259.91)",
				100: "oklch(0.9 0.048 259.91)",
				200: "oklch(0.8 0.048 259.91)",
				300: "oklch(0.7 0.048 259.91)",
				400: "oklch(0.6 0.048 259.91)",
				500: "oklch(0.5 0.048 259.91)",
				600: "oklch(0.4 0.048 259.91)",
				700: "oklch(0.3 0.048 259.91)",
				800: "oklch(0.2 0.048 259.91)",
				900: "oklch(0.1 0.048 259.91)",
				950: "oklch(0.05 0.048 259.91)",
				DEFAULT: "oklch(0.252 0.048 259.91)",
			},
			dark: {
				DEFAULT: "oklch(0.115 0.048 259.91)", // oxford
			},
			maximumYellow: {
				50: "oklch(0.95 0.201 113.9)",
				100: "oklch(0.9 0.201 113.9)",
				200: "oklch(0.8 0.201 113.9)",
				300: "oklch(0.7 0.201 113.9)",
				400: "oklch(0.6 0.201 113.9)",
				500: "oklch(0.5 0.201 113.9)",
				600: "oklch(0.4 0.201 113.9)",
				700: "oklch(0.3 0.201 113.9)",
				800: "oklch(0.2 0.201 113.9)",
				900: "oklch(0.1 0.201 113.9)",
				950: "oklch(0.05 0.201 113.9)",
				DEFAULT: "oklch(0.9406 0.201 113.9)",
			},
			cultured: {
				50: "oklch(0.95 0 0)",
				100: "oklch(0.9 0 0)",
				200: "oklch(0.8 0 0)",
				300: "oklch(0.7 0 0)",
				400: "oklch(0.6 0 0)",
				500: "oklch(0.5 0 0)",
				600: "oklch(0.4 0 0)",
				700: "oklch(0.3 0 0)",
				800: "oklch(0.2 0 0)",
				900: "oklch(0.1 0 0)",
				950: "oklch(0.05 0 0)",
				DEFAULT: "oklch(0.9431 0 0)",
			},
			offWhite: "oklch(0.9904 0.002 286.4)",
			// ---
			// panel: "oklch(0.252 0.048 259.91)", // page background
			row: "rgba(255, 255, 255, 0.05)", // stem row / card surface on the oxford ground
			ink: "#f5f5f5", // primary text (neutral-100); active mute button
			// dim: "#cbd5e1", // secondary text (slate-300)
			line: "rgba(255, 255, 255, 0.12)", // hairline borders,
		},
		container: {
			"8xl": "96rem",
		},
	},
	// Everything src/app.html uses: it is outside the Svelte pipeline, so the
	// classes are also safelisted (filesystem scanning alone is not enough in
	// every mode).
	safelist: [
		"from-blue-950/20",
		"to-blue-950/40",
		"font-sans",
		"font-mono",
		"bg-dark",
		"bg-oxford",
		"bg-oxford-800",
		"bg-oxford-900",
		"bg-gradient-to-br",
		"bg-#090E19",
		"from-blue-950/2",
		"from-oxfordDark",
		"to-oxford",
		"text-slate-100",
		"max-w-screen",
		"max-w-full",
		"min-h-screen",
		"overflow-x-hidden",
		"overflow-x-clip",
		"scroll-smooth",
		"text-on-dark",
		"to-blue-950/40",
		"grid",
		"grid-cols-1",
		"grid-rows-[auto_1fr_auto]",
		"link-dim",
		"min-h-screen",
		"via-dark",
		"w-full",
	],
	shortcuts: [
		[
			"device-chrome",
			`
			bg-slate-400
			bg-gradient-to-br
			from-slate-500/10
			via-slate-500/60
			to-slate-500/80
			rounded-lg
			shadow-xl
			shadow-oxford-950
			`,
		],
		[
			"device-chrome-black",
			`
			bg-black
			bg-gradient-to-br
			from-oxford-800/10
			via-oxford-850/10
			to-oxford-900/50
			rounded-xl
			shadow-xl
			shadow-oxford-950
			`,
		],
		[
			"device-window-bevel-md",
			`
			border
			border-2
			border-blue-200/10
			rounded-8px
			`,
		],
		[
			"device-field",
			`
			bg-dark
			rounded-md
			text-0.95em
			sm-font-500
			px-3
			text-nowrap
			text-blue-100/80
			leading-none
			py-1
			w-auto
			focus-(border-accent outline-none)
			truncate
			`,
		],
		[
			"device-screen",
			`
			border
			border-1
			border-white/10
			bg-dark
			rounded-md
			text-0.95em
			sm-font-500
			px-3
			shadow
			text-nowrap
			text-blue-100/80
			leading-none
			pt-3
			pb-4
			w-auto
			focus-(border-accent outline-none)
			overflow-hidden
			`,
		],
		[
			"device-button-xs",
			`text-blue-100/80
			flex
			h-28px
			items-center
			justify-center
			gap-2
			rounded-md
			px-1
			py-2
			bg-slate-800
			select-none
			text-center
			text-shadow
			text-current
			text-13px
			shadow
			min-w-32px
			hover-bg-slate-900`,
		],
		[
			"device-button-sm",
			`text-blue-100/80
			flex
			h-38.5px
			items-center
			justify-center
			gap-2
			rounded-md
			px-1
			py-2
			bg-slate-800
			select-none
			text-center
			text-shadow
			text-current
			text-13px
			shadow
			min-w-32px
			hover-bg-slate-900`,
		],
		[
			"device-button-drum-combo",
			`
			flex
			bg-dark
			items-center
			justify-start
			min-w-100px
			px-2
			py-1
			rounded-md
			select-none
			truncate
			text-14px
			text-blue-100/80
			text-shadow
			w-160px
			sm-h-28px
			sm-text-13.5px
			sm-min-w-96px
			sm-w-96px
			md-h-40px
			md-min-w-120px
			md-w-120px
			lg-text-15px`,
		],
		[
			"device-button-lg",
			`text-blue-100/80
			flex
			h-38.5px
			items-center
			gap-2
			rounded-md
			px-3
			py-2
			bg-slate-800
			select-none
			text-shadow
			text-current
			text-15px
			shadow
			min-w-100px
			hover-bg-slate-900`,
		],
		[
			"device-button-xl",
			`text-blue-100/80
			flex
			h-38.5px
			items-center
			gap-2
			rounded-md
			px-3
			py-2
			bg-slate-800
			text-shadow
			text-current
			text-18px
			select-none
			shadow
			min-w-100px
			hover-bg-slate-900`,
		],
		[
			"device-button-group-label",
			`
			border-b
			border-current/50
			font-500
			leading-tight
			mb-2
			min-w-fit
			opacity-80
			pb-1
			select-none
			text-16px
			text-dark
			sm-text-12px
			md-text-13px
			`,
		],
		[
			"device-button-label",
			`
			font-500
			leading-tight
			mb-1
			min-w-fit
			opacity-80
			select-none
			text-16px
			text-dark
			sm-text-12px
			md-text-13px`,
		],

		[
			"device-button-record",
			`
			before-block
			before-content-['_']
			before-i-ph-record-fill
			before-bg-red-500/70`,
		],
		[
			"device-button-stop",
			`
			before-block
			before-content-['_']
			before-i-ph-stop-fill
			before-bg-blue-100/70`,
		],
		[
			"device-button-play",
			`
			before-block
			before-content-['_']
			before-i-ph-play-fill
			before-bg-blue-100/70`,
		],
		[
			"device-button-pause",
			`
			before-block
			before-content-['_']
			before-i-ph-pause-fill
			before-bg-blue-100/70`,
		],
		[
			"device-button-bump-up",
			`
			relative
			before-block
			before-content-['_']
			before-i-ph-triangle-fill
			before-bg-slate-800
			before-text-2.5em
			before-leading-none
			rotate-90`,
		],
		[
			"device-button-bump-down",
			`
			relative
			device-button-bump-up
			before-rotate-180`,
		],
		[
			"device-button-skip-back",
			`
			before-block
			before-content-['_']
			before-i-ph-skip-back-fill
			before-bg-blue-100/70`,
		],
		[
			"device-button-loop",
			`
			before-block
			before-content-['_']
			before-i-ph-arrows-clockwise-fill
			before-bg-blue-100/70`,
		],
		[
			"device-fader-button-sm",
			`
			bg-device-button-face
			border
			border-current/10
			flex
			flex-none
			font-600
			h-20px
			items-center
			justify-center
			rounded
			text-11px
			text-current/90
			w-20px
			hover-bg-device-button-face-lighter
			hover-text-current
			aria-pressed-bg-accent-2
			aria-pressed-text-on-accent
			aria-pressed-hover-bg-accent-2/90
			aria-pressed-border-accent-2
			`,
		],
		[
			"device-fader-menu-button-sm",
			`
			bg-device-button-face
			border
			border-current/10
			flex
			flex-none
			font-600
			h-20px
			items-center
			justify-center
			rounded
			text-11px
			text-current/90
			w-20px
			hover-bg-device-button-face-lighter
			hover-text-current
			data-[active=true]-text-accent-2
			data-[open=open]-bg-accent-2
			data-[open=open]-text-on-accent
			data-[open=open]-hover-bg-accent-2/90
			data-[open=open]-border-accent-2
			`,
		],
		[
			"device-fader-menu-button-subtle",
			`
			bg-light/5
			border
			border-current/1
			flex
			flex-none
			font-600
			h-20px
			items-center
			justify-center
			rounded
			text-11px
			text-current/90
			w-20px
			hover-bg-device-button-face-lighter
			hover-text-current
			data-[active=true]-text-accent-2
			data-[open=open]-bg-accent-2
			data-[open=open]-text-on-accent
			data-[open=open]-hover-bg-accent-2/90
			data-[open=open]-border-accent-2
			`,
		],
		[
			"device-fader-button-record-sm",
			`
			device-fader-button-sm
			text-red-500/90
			hover-text-red-500
			border-light/10
			aria-pressed-bg-red-500
			aria-pressed-text-light
			aria-pressed-hover-bg-red-600
			aria-pressed-hover-text-light
			aria-pressed-border-red-500
			`,
		],
		["footer-link", "underline underline-offset-4 opacity-80 hover-opacity-100 hover-text-accent"],
		["infobox-sm", "text-14px grid px-4 py-3 border-current/30 border rounded-md bg-blue-300/10"],
		[
			"link",
			"underline underline-offset-3 opacity-100 hover-text-accent text-nowrap decoration-current/60 hover-decoration-current",
		],
		[
			"link-dim",
			"inline-block underline underline-offset-3 opacity-90 hover-opacity-100 hover-text-accent text-nowrap decoration-current/80 hover-decoration-current",
		],
		[
			"marketing-demo-heading",
			"mt-8 mb-3 text-blue-300 font-mono uppercase leading-tight text-0.9em",
		],
		[
			"marketing-demo-cta",
			"flex items-center gap-2 text-blue-300 bg-blue-200/10 max-w-fit rounded-md mt-5 mb-5 px-3 py-1 text-14px relative after-content-['t'] after-i-ph-arrow-down after-inline-flex after-w-4 after-h-4",
		],
		[
			"marketing-demo-container",
			"bg-blue-100/2 -mx-4 px-4 pt-4 pb-5 border-y border-blue-300/5 shadow sm:mx-0 sm:px-5 sm:rounded-lg sm:border max-w-1600px",
		],
		[
			"marketing-headline",
			"font-serif max-w-prose mb-4 text-balance text-19px lg-text-24px leading-snug",
		],
		["marketing-box", "bg-blue-300/5 border rounded-md border-current/20 px-4 pt-4 pb-3"],
		["marketing-section-heading", "font-mono uppercase text-accent text-0.85em leading-tight mb-5"],
		["marketing-topic-heading", "leading-tight font-serif font-400 text-1.4em mb-2"],
		["marketing-paragraph", "mb-3 leading-relaxed font-sans opacity-80 text-blue-50 max-w-prose"],
		["marketing-faq-heading", "leading-tight font-serif font-400 text-1.2em mb-2"],
		["marketing-faq-text", "mb-3 leading-relaxed font-sans opacity-80 text-blue-50 text-0.95em"],
		["text-on-dark", "text-blue-50"],
		// ---- lj-website -------------------------------------------------------
		[
			"button",
			`
				border
				border-current
				flex
				gap-2
				items-center
				max-w-fit
				opacity-90
				px-3
				py-1.5
				rounded
				text-[0.9em]
				disabled-opacity-40
				disabled-pointer-events-none
				hover-text-oxford
				hover-bg-accent
				hover-opacity-100

			`,
		],
		[
			"button-outline",
			"flex gap-2 items-center justify-center px-3 py-2 leading-tight border border-current opacity-90 hover-text-accent hover-opacity-100 rounded select-none",
		],
		[
			"button-popover-close",
			`
				after-content-['_']
				after-block
				after-i-ph-x-bold
				border
				border-blue-100/5
				flex
				items-center
				justify-center
				text-1em w-2em
				h-1.5em
				opacity-90
				rounded-md
				text-1.25em
				hover-opacity-100
				hover-bg-blue-100/5`,
		],
		["button-sm", "text-14px py-1"],
		["button-xs", "text-12px py-1"],
		["button-accent", "button text-accent hover-text-oxford"],
		["button-red", "button hover-text-current hover-bg-red-500"],
		[
			"button-accent-solid",
			"button text-oxford bg-accent hover-outline outline-accent outline-offset-4 hover-text-oxford hover-shadow-lg",
		],
		[
			"button-record",
			"button button-sm border-none bg-red-600 text-white disabled-opacity-40 hover-bg-red-600 !hover-text-white text-nowrap",
		],
		["page-x-padding", "px-4 sm:px-6 md:px-7 lg:px-8 xl:px-16 2xl:px-24"],
		["home-page-x-padding", "px-4 sm:px-6 md:px-7 lg:px-8 xl:px-24 2xl:px-48"],
		["main-y-padding", "pt-10 pb-14 lg:(pt-12 pb-16) xl:(pt-14 pb-20) 2xl:(pt-16 pb-22)"],
		[
			"max-w-article",
			"max-w-none sm:max-w-[34rem] md:max-w-[36rem] lg:max-w-[38rem] xl:max-w-[40rem] 2xl:max-w-[45rem]",
		],
		["heading-1", "text-balance font-700 text-accent mb-3 text-32px lg:text-32px leading-snug"],
		["heading-2", "font-700 text-white mb-3 text-20px lg:text-22px"],
		["heading-3", "font-500 text-white mb-3 text-18px lg:text-18px"],
		[
			"nav-link",
			`
			decoration-current/10
			opacity-90
			underline
			underline-offset-4
			hover-opacity-100
			hover-text-accent`,
		],
		[
			"list-tile",
			"bg-blue-300/5 rounded-md border border-current/40 block px-4 py-3 text-18px hover-text-accent hover-border-accent hover-bg-accent/5 lg-text-20px leading-tight",
		],
		["app-page-heading", "font-serif text-24px lg-text-30px leading-snug"],
		[
			"app-list-tile",
			`bg-blue-100/5
			 border
			 border-current/40
			 block
			 leading-tight
			 px-4
			 py-3
			 rounded-md
			 text-18px
			 hover-border-accent
			 hover-bg-accent/5
			`,
		],
		["app-tile-meta", "mt-2 opacity-85 text-0.75em group-hover-opacity-100 leading-snug"],
		["app-tile-text", "mt-2 block text-0.8em opacity-90 leading-snug group-hover-opacity-100"],
		["app-tile-heading", "flex gap-2 items-center leading-tight"],

		["app-section-heading", "font-mono uppercase text-accent text-0.95em leading-tight mb-2"],
		["app-section-subheading", "opacity-90"],
		[
			"app-input-field",
			`
			bg-blue-100/5
			block
			border
			border-current/40
			leading-tight
			px-3
			py-2
			rounded-md
			text-18px
			hover-border-accent
			hover-bg-accent/5`,
		],
		[
			"app-input-field-lg",
			`
			bg-blue-100/5
			block
			border
			border-current/40
			leading-tight
			px-4
			py-3
			rounded-md
			text-18px
			w-full
			hover-border-accent
			hover-bg-accent/5`,
		],

		// ---- app ---------------------------------------------------------------
		["page", "page-x-padding main-y-padding grid grid-cols-1 gap-8 place-content-start"],
		["surface", "rounded border border-white/10 bg-row"],
		["tile", "border border-white/10 rounded p-6"],
		[
			"field",
			"block w-full rounded border border-white/15 bg-black/20 px-3 py-2 text-neutral-100 placeholder:text-slate-400 focus:(border-accent outline-none)",
		],
		// An address with a fixed start and an editable end ("/band/projects/" + the slug) as one
		// field: one font, size and line for both parts so they sit on one line, the start never
		// wrapping. When the two do not fit, the start is cut at its left (its end is what the
		// slug continues) and the slug keeps at least 6rem.
		[
			"slug-field",
			"mt-1 flex items-center rounded border border-white/15 bg-black/20 pl-3 font-mono text-sm leading-6 focus-within:border-accent",
		],
		[
			"slug-prefix",
			"flex min-w-0 max-w-[60%] shrink justify-end overflow-hidden whitespace-nowrap",
		],
		[
			"slug-input",
			"block min-w-24 flex-1 bg-transparent py-2 pr-3 font-mono text-sm leading-6 text-neutral-100 outline-none",
		],
		["tab", "px-3 py-1 text-xs"],
		["tab-active", "tab bg-accent text-oxford"],
		["tab-idle", "tab hover-current/80"],

		// barmark's chart look: the renderer's custom properties on the chart's
		// container. Since 2026-11-13 a paper chart: a soft white paper and the
		// site's navy as ink on the renderer's light palette (chartHtml.ts draws
		// with theme "light"), chosen by Kevin over the earlier dark look.
		[
			"barmark-look",
			[
				"[--barmark-size:15.5px] [--barmark-paper:oklch(97.8%_0.02_258.51)] [--barmark-ink:#00061A]",
				// The muted colour (meta line, holds, bar numbers, braces) is the ink at 90%, not the palette's brown (Kevin, 2026-11-13).
				"[--barmark-muted:rgb(0_6_26/0.9)]",
				'[--barmark-text-font:"Noto_Serif",Georgia,serif] [--barmark-label-font:"Noto_Sans",system-ui,sans-serif]',
			].join(" "),
		],
		// Chart / lyrics typography, shared by the read-only <article> and the
		// woof-editor surface (its own body styles are zero-specificity, so these
		// win). Written like replicator's `article-body`: direct-child selectors
		// plus sibling rules for vertical rhythm. Chord grids live in code blocks.
		[
			"chart-body",
			[
				"text-15px leading-relaxed",
				// headings
				"[&>h1]:(text-22px font-700 text-accent)",
				"[&>h2]:(text-18px font-700 text-accent)",
				"[&>h3]:(text-16px font-700)",
				"[&>h4]:(text-15px font-700 italic)",
				"[&>*_+h2]:mt-6",
				"[&>*_+h3,&>*_+h4]:mt-5",
				"[&>h1_+*,&>h2_+*,&>h3_+*,&>h4_+*]:mt-2",
				// paragraphs keep their line breaks: lyric lines
				"[&>p]:(whitespace-pre-wrap opacity-90)",
				"[&>p_+p,&>p_+ul,&>p_+ol,&>p_+pre,&>p_+blockquote]:mt-3",
				// lists
				"[&>ul]:(list-disc pl-5)",
				"[&>ol]:(list-decimal pl-5)",
				"[&>ul,&>ol]:(grid grid-cols-1 gap-1 opacity-90)",
				"[&>ul_+*,&>ol_+*]:mt-3",
				// quotes
				"[&>blockquote]:(pl-3 border-l-3 border-accent/60)",
				"[&>blockquote_+*]:mt-3",
				// code: chord grids
				"[&>pre]:(px-3.5 py-3 rounded-md bg-black/30 overflow-x-auto text-14px leading-normal)",
				"[&>pre_+*]:mt-4",
				"[&_code]:font-mono",
				"[&_:not(pre)>code]:(px-1.5 py-0.5 rounded bg-black/30)",
				// misc
				"[&>hr]:(border-0 border-t border-white/15 my-5)",
				"[&_a]:(underline underline-offset-3 text-accent)",
				"[&>table]:(border-collapse mt-3)",
				"[&_th,&_td]:(border border-white/15 px-2 py-1)",
				"[&_section.footnotes]:(mt-6 pt-3 border-t border-white/15 text-13px)",
			].join(" "),
		],
		[
			"chart-editor",
			[
				"[--woof-accent:#ebf92f]",
				"[--woof-accent-soft:#f5fb8f]",
				"[--woof-menu-bg:hsl(217,48%,12%)]",
				"[--woof-menu-fg:#f5f5f5]",
				"[--woof-menu-hover:#21355b]",
				"[--woof-gutter-bg:#21355b]",
				"[--woof-gutter-fg:#f5f5f5]",
				"[--woof-input-bg:hsl(217,48%,10%)]",
				"[--woof-popover-bg:#21355b]",
				"[--woof-popover-fg:#f5f5f5]",
				"[--woof-popover-border:rgba(255,255,255,0.2)]",
				"[&_.woof-editor-body]:(min-h-64 outline-none)",
			].join(" "),
		],
	],
	transformers: [transformerDirectives(), transformerVariantGroup()],
});
