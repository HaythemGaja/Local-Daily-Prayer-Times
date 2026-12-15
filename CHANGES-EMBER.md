# CHANGES-EMBER — Perfecting pass (fresh eyes)

Scope: read the whole tree (`index.html`, `manifest.json`, `service_worker.js`)
as if new, fix real defects with the smallest correct change, restate the
rest. No redesign, no new features, no layout/content changes beyond row
order/visibility. No files were deleted. The empty `src=""` attribute on the
monthly iframe was removed (see F7) and the service worker cache was bumped
`v1` → `v2` (see F5). Nothing was committed; this tree has no `.git`.

## Fixes applied

### PWA wiring (was disconnected, then broken by path)

- **F1 — Manifest was never linked.** `index.html` carried only
  `<!-- PWA Manifest Link (REMOVED) -->` while `manifest.json` sat orphaned.
  Restored `<link rel="manifest" href="manifest.json">` (relative, so it
  works under subpath hosting) and added a matching
  `<meta name="theme-color" content="#10b981">`.
- **F2 — Service worker was never registered.** Registration had been removed
  "to resolve path error", leaving `service_worker.js` dead. Restored a
  feature-detected registration of the relative path `service_worker.js`
  on `window load` (via `addEventListener`, not an `onload` assignment);
  failures are logged with `console.error` and never block the page.
- **F3 — Precache paths broke under subpath hosting.** The worker cached
  absolute `/`, `/index.html`, `/manifest.json`. Served from a project
  subpath (e.g. GitHub Pages), those resolve to the domain root and 404 —
  this is the recorded "path error". Precache is now same-origin relative
  only: `./`, `./index.html`, `./manifest.json`.
- **F4 — One bad URL voided the whole precache.** `cache.addAll(...)` is
  atomic, and the list included cross-origin `https://cdn.tailwindcss.com`,
  whose failure discarded the entire shell (the old `.catch` then swallowed
  the error silently). The Tailwind CDN URL is out of the precache and each
  URL is now cached independently with `Promise.allSettled`; individual
  failures are logged per URL.
- **F5 — No update path; users stuck on the first cache forever.** The old
  worker was cache-first with a never-bumped `v1` name, no `skipWaiting`,
  and no old-cache cleanup. Cache is now `islamic-dashboard-cache-v2`;
  install calls `skipWaiting()`, activate deletes every other cache and
  calls `clients.claim()`.
- **F6 — Fetch handler intercepted everything with one stale strategy.**
  It now bypasses non-GET and non-http(s) requests; top-level navigations
  (`mode === 'navigate'`, `destination === 'document'`) are network-first
  with cache-then-shell (`./index.html`) fallback when offline; other GETs
  are cache-first with runtime caching of successful same-origin responses
  only (`url.origin === self.location.origin`). Cross-origin responses
  (Tailwind script, islamicfinder iframes) are fetched live and never
  stored, and the shell fallback cannot leak into a widget iframe because
  it is restricted to top-level documents. (This last guard caught a flaw
  in the first draft of this fix during self-review.)

### Monthly widget markup and script

- **F7 — Empty `src=""` on the monthly iframe.** An empty reference resolves
  against the page URL, causing a pointless self-fetch/blank frame; the
  frame only gains content when the button assigns a real URL. Removed the
  attribute entirely; `loadMonthlySchedule()` still assigns `iframe.src` on
  click exactly as before.
- **F8 — Monthly iframe title hardcoded a location the URL never selects.**
  `title="monthly-prayer-times-bloomington"` claimed Bloomington while the
  constructed URL sets no location (see N2). Title is now the generic
  `monthly-prayer-times`, matching the other iframes' naming.
- **F9 — Controls dead until `window.onload`.** Population and the click
  handler were bound in a `window.onload =` assignment, which waits for the
  Tailwind CDN and both eager iframes and would clobber any other `onload`
  handler. Init now runs on `DOMContentLoaded`, so the dropdowns and button
  work as soon as the document is parsed.
- **F10 — Two separate `new Date()` calls** for year and month could
  disagree if midnight fell between them. One `now` is captured and both
  values derive from it.
- **F11 — No validation in `loadMonthlySchedule()`.** An empty selection
  would have produced `month=undefined` in the heading and URL. Added an
  early return when month, year, or the derived month name is missing.

### Accessibility and small markup defects

- **F12 — Invisible keyboard focus.** The selects had `focus:ring-primary`
  (color only, width 0) and the button had no focus style at all. Selects
  now use `focus:ring-2 focus:ring-emerald-600` (emerald-600 on white is
  3.77:1, computed — above the 3:1 non-text threshold; the brand
  `#10b981` ring was 2.54:1) and the button gained
  `focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2`.
  This is a visibility fix only; the text palette itself is untouched (N4).
- **F13 — Button relied on the implicit `type="submit"`.** Harmless outside
  a form today, a latent bug inside one. Now `type="button"`.
- **F14 — No `main` landmark.** The widget column changed from `<div>` to
  `<main>` with identical classes; layout is unchanged.
- **F15 — Missing favicon (404 on every load).** Added an inline SVG
  data-URI icon (emerald rounded square, "ID"). No new asset file.
- **F16 — Special-days iframe used a redirecting URL and loaded eagerly
  below the fold.** Observed `301` to the trailing-slash URL during this
  pass; the canonical `https://www.islamicfinder.org/specialislamicdays/`
  is now used with `loading="lazy"`. The above-fold daily widget stays
  eager; the monthly frame already loads on demand.
- **F17 — Hover lift ignored reduced-motion.** Added a
  `@media (prefers-reduced-motion: reduce)` block disabling the widget
  `transform`/`transition`.
- **F18 — Manifest icon declarations lied about the payload.** Both icons
  declared `"type": "image/png"` with sizes `192x192`/`512x512`, but the
  hosted URLs return `image/svg+xml` (HEAD observed this pass, with
  `Access-Control-Allow-Origin: *`). Declarations corrected to
  `"type": "image/svg+xml"`, `"sizes": "any"`. Hosting itself remains
  third-party — see N5.

## Tests

No test harness, `package.json`, Makefile, or CI existed in the tree, so
there were no pre-existing test/build commands to run. A zero-dependency
suite was added at `tests/ember.test.mjs` (Node built-in `node:test`,
Node v24.21.0 on this machine) pinning every fix above as a source/contract
test, plus parse checks for both inline scripts and the worker:

- `node --test tests/ember.test.mjs` → **20 tests, 20 pass, 0 fail.**
- `node --check service_worker.js` → syntax OK.
- `python3 -m json.tool manifest.json` → valid JSON.
- Honest note: the first invocation used was `node --test tests/`, which
  failed on this Node (`MODULE_NOT_FOUND` — the runner treated the
  directory as a module). The explicit-file form above is the correct one
  and is what the test header now documents. The suite is a contract/parse
  suite; it does not render the page (see Unverified).

## Found, not fixed (mechanism stated)

- **N1 — Tailwind Play CDN in production** (`https://cdn.tailwindcss.com`).
  Requires network, logs a production warning, cannot carry SRI, and leaves
  the page unstyled offline. The real fix is a build step or inlined CSS —
  tooling/redesign outside this pass's envelope. Restated as-is.
- **N2 — "Local" and fixed heights are the widget's business, not ours.**
  The monthly URL sets no location; during this pass the monthly endpoint
  set a `detectedLocation` cookie server-side, confirming location is
  inferred (IP/cookie) by islamicfinder. All three frames use fixed pixel
  heights with `scrolling="no"`, so widget content changes can clip or
  leave gaps, and auto-resize would need widget `postMessage` support that
  nothing in this tree evidences. Changing heights would be guessing at
  rendered content (see Unverified).
- **N3 — No `sandbox` / `referrerpolicy` on the iframes.** A `sandbox`
  attribute chosen blind could blank the widgets (they need script, and
  possibly storage/popups); `referrerpolicy` could change the widget's
  location inference. Both need a rendered check against the live widgets,
  which this pass did not perform. Left unset rather than guessed.
- **N4 — Text contrast fails WCAG AA in three places (design tokens, not
  touched).** Computed with the WCAG luminance formula this pass:
  `#10b981` heading span on `#f3f4f6` = **2.30:1** (AA large-text needs
  3:1); `gray-500` subtitle on `#f3f4f6` = **4.39:1** (AA normal needs
  4.5:1); white button text on `#10b981` = **2.54:1** (needs 4.5:1).
  Passing today: labels `gray-600` on white 7.56:1, headings `gray-700`
  on white 10.31:1. One-class remedies, computed and ready for an owner
  decision since palette changes sit outside "row order/visibility":
  heading `text-emerald-700` (4.98:1), subtitle `text-gray-600` (6.87:1),
  button `bg-emerald-700` (5.48:1).
- **N5 — Manifest icons are hosted by a third-party placeholder service.**
  Declarations now match the observed SVG payload (F18) and the responses
  carry `Access-Control-Allow-Origin: *`, but install/offline icons still
  depend on `placehold.co` uptime and behaviour. Proper fix is committed
  local icon assets — new binary files beyond a minimal declaration fix.
- **N6 — Restated limitations.** The selects are empty if JavaScript is
  disabled (options are generated by `populateDropdowns()`; pre-rendering
  them would duplicate `MONTH_NAMES`). The obsolete `scrolling="no"`
  attribute is retained: browsers still honour it, and swapping it for CSS
  was not verified against the widgets' internal scrolling. Line endings:
  `index.html`/`manifest.json` remain CRLF as shipped; the rewritten
  `service_worker.js` is LF. No `.gitattributes` added.

## Checked and restated correct (unchanged)

- Tailwind config loads after the CDN script, so `tailwind.config` applies.
- No XSS sink: options and the heading use `createElement`/`textContent`;
  the widget URL is built with `URLSearchParams` (values encoded).
- Month handling is correct: options are 1–12 for the API, the name lookup
  subtracts 1, defaults are the current month/year, years span ±5.
- Labels are properly associated (`for` + wrapping); `lang`, charset, and
  viewport meta are correct; every URL is https (no mixed content).
- All three widget endpoints answered this pass without
  `X-Frame-Options` or CSP `frame-ancestors` restrictions (HEAD checks),
  and the monthly endpoint returned 200 with the URL shape the page
  builds — framing is permitted at the header level.
- Manifest `theme_color`/`background_color` match the page palette;
  `start_url: "."` and `display: "standalone"` are valid.

## Unverified (plainly)

- **No browser rendering was done** (no emulator, per instructions, and no
  headless-browser pass): visual layout, widget clipping, Tailwind runtime
  styling, and screen-reader behaviour are unverified.
- **PWA installability and offline behaviour were not exercised live** in a
  browser; the worker logic is verified by syntax/contract tests and code
  reading only, including the top-level-only shell fallback (F6).
- **Live widget content** (whether each frame shows the right location and
  fits its fixed height without clipping) was verified only at the HTTP
  header level, not by rendering.
- Contrast ratios are computed values (WCAG formula), not measured with a
  browser or assistive technology.
