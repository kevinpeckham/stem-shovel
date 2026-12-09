# Styling

The look is lightningjar.com's. `uno.config.ts` mirrors
lightning-jar/lj-website's config: wind4 with its reset, self-hosted web
fonts (Noto Sans 400/600/700 and Noto Serif 400 regular and italic, latin
and latin-ext, as woff2 in `static/fonts`, declared in a preflight with
`theme.font` stacks; Bunny Fonts' CSS API started answering with jsdelivr
URLs on 2026-11-05 and the CSP blocked them, FINDINGS.md), the same palette
and shortcuts (`button`,
`button-accent`, `page-x-padding`, `main-y-padding`, `max-w-article`,
`app-page-heading`, `heading-2`), Phosphor icons via `presetIcons` (`i-ph-…`,
`@iconify-json/ph`), and `@unocss/extractor-svelte`.

Rules:

- **Every style is a UnoCSS utility or a shortcut.** No stylesheets of our
  own, no `<style>` blocks. Shortcuts stay inline in `uno.config.ts`; the
  config is not abstracted into modules.
- **App shortcuts**: `page` (`page-x-padding main-y-padding` grid), `surface`,
  `tile`, `field`, `link-dim`, `tab-active` / `tab-idle`, `chart-body` and
  `chart-editor`. `chart-body` is written like replicator's `article-body`:
  direct-child selectors (`[&>h2]:(…)`) plus sibling rules for rhythm
  (`[&>p_+p]:mt-3`). Comments inside a shortcut go between the array's
  strings, which are `.join(" ")`ed. The chord chart itself is not
  `chart-body` typography: `@barmark/render` draws it inside a shadow
  root with its own stylesheet (`server/chartHtml.ts`,
  `components/ChartHtml.svelte`), reading its palette from `--barmark-*`
  custom properties on the host: the `barmark-look` shortcut in
  `uno.config.ts` carries the look (15.5px chords, Noto Serif for lyrics
  and note lines, Noto Sans for labels, chosen by Kevin on barmark.dev
  2026-11-01; since 2026-11-13 a paper chart: `#00061A` ink on a soft
  white paper, `oklch(97.8% 0.02 258.51)`, and the muted color of the
  meta line, holds, bar numbers and braces the ink at 90%, over the
  renderer's light palette, which `chartHtml.ts` draws with
  `theme: "light"`; the renderer's README lists every `--barmark-*`
  property the look may set), on
  `ChartHtml`'s wrapper and the editor's live `ChartPreview`; both take a
  `paper` prop that sets `--barmark-paper` inline on that wrapper, over
  the shortcut's paper (`SongDocPanel`'s `chartPaper`; nothing sets it
  since the home page's demo took the paper too). Its font, Edwin, is registered once on the
  document by the `<style data-barmark-font>` in `src/app.html`
  (`static/fonts/barmark`, SIL Open Font License; a test keeps the rule
  and the file in step with the package), because a browser ignores an
  `@font-face` inside a shadow root and the `<barmark-chart>` element would
  otherwise register its own. Noto Serif is loaded in two entries, roman
  and italic: `###` note lines are italic, and one entry with
  `italic: true` would make every lyric italic (the brief's font trap).
- **Page structure follows lj-website**: a `page` wrapper, an `app-page-heading` title,
  `heading-2` sections, `max-w-article` for prose.
- **Semantic tokens** (`bg-panel`, `bg-row`, `text-dim`, `border-line`,
  `bg-playhead`, `bg-solo`, `text-wave`, `text-waveDim`) are defined with the
  palette in `uno.config.ts`. The waveform canvas reads its color from its
  own computed `color` (set by `text-wave` / `text-waveDim`), so no module
  exports the palette.
- **Classes used in `src/app.html` are safelisted**; that file is outside the
  Svelte pipeline.
- Icons are empty `<span>`s; `presetIcons` is configured with
  `extraProperties: { display: "inline-block" }` so they do not collapse.

## Lists: search, sort and filters

A list that is loaded whole and needs narrowing (the admin's Accounts,
Users, Bug reports, Feature requests, Support requests and AI requests)
gets one row of controls above it, `ListControls.svelte`: a search box,
the sorts in a menu, then each filter as a row of buttons with All first.
Once anything is asked, a line under them says how many rows are left,
with a Clear. The layout follows Replicator's repository pages (search,
sort, filters); the search follows the Lightning Jar site's listing pages
(every word typed must be found somewhere in the row's text).

- **The page says what the list offers** in a `ListViewConfig`
  (`utils/applyListView.ts`): the row's text the search reads, the sorts
  (the first is the one the list opens in; a sort with no `value` is the
  order the server sent), and the filters (a few named values each, one
  chosen at a time). Bug reports and feature requests share theirs
  (`utils/reportListConfig.ts`).
- **`createListView(config, rows, pageQuery())`**
  (`state/listView.svelte.ts`) holds what was asked and gives back
  `view.rows`, which the page draws in place of its data. The search, the
  sort and the filters combine: a row must pass all of them.
- **The view lives in the page's address** (`?q=…&sort=…&<filter>=…`,
  `utils/listViewQuery.ts` and `listViewFromParams.ts`), written with
  SvelteKit's `replaceState` a quarter second after the last change
  (`utils/pageQuery.ts`), so a reload, the Back button from a row's own
  page and a copied link keep it, and no load runs again. A sort or a
  value the list does not offer is ignored, so an old link still opens.
  Kevin approved keeping the view in the address (2026-12-09).
- **Nothing is fetched**: the filtering is in the browser over the rows
  the page already has. A list that loads only part of its table says so
  (AI requests shows the last 50 calls and searches those; a search of
  the full history on the server is not wanted for now: Kevin,
  2026-12-09).
- A table with sortable column headers (Songs, Sessions, Projects) keeps
  `SortHeader.svelte` and `utils/sortRows.ts`; `applyListView` sorts with
  the same function.
