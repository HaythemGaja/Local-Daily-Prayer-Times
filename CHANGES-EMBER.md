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

## Second fresh-eyes pass (Ember, 2026-12-15)

Scope: re-read the post-first-pass tree as if new. First-pass fixes were not
redone; the only first-pass item revisited is N4 (contrast), completed below
under the brief's allowance for visibility changes — disclosed here rather
than silently. No files were deleted. `manifest.json` is untouched this
pass. `index.html` edits preserved its shipped CRLF line endings (verified
with `file` after editing). Nothing was committed; this tree has no `.git`.

### Fixes applied

- **S1 — Awaited `cache.put()` could reject a successful fetch.**
  In `service_worker.js` the runtime-caching `await cache.put(...)` sat
  inside the same `try` as `fetch(request)`. Per the Cache API spec,
  `put()` rejects responses carrying `Vary: *`, so one such same-origin
  response turned a successful network load into a `respondWith` rejection
  (user-visible network error). Reproduced before fixing by running the
  real worker in a Node `vm` against fake Cache/fetch host APIs: the fetch
  promise rejected with the put error. `put()` is now wrapped in its own
  `try/catch` that logs `Failed to cache response:` and always returns the
  network response.
- **S2 — Text contrast failed WCAG AA (completes first-pass N4).** Ratios
  were recomputed independently this pass (WCAG luminance formula) and
  matched the first-pass values exactly (2.30:1, 4.39:1, 2.54:1) before
  fixing. One class each: heading span `text-primary` →
  `text-emerald-700` (**4.98:1** on `#f3f4f6`, large text needs 3:1);
  subtitle `text-gray-500` → `text-gray-600` (**6.87:1**, normal text needs
  4.5:1); button `bg-primary` → `bg-emerald-700` (white text **5.48:1**)
  with its hover `hover:bg-emerald-600` → `hover:bg-emerald-800`
  (**7.68:1**) — the old hover shade (3.77:1) would have failed AA during
  hover once the base state was corrected, so the pair was changed together.
  The first-pass focus ring (`focus:ring-emerald-600`, 3.77:1 against white)
  already passes the 3:1 non-text threshold and is unchanged.
- **S3 — Unguarded Tailwind config threw when the CDN failed.** The inline
  config script assigned `tailwind.config = {...}` unconditionally; if
  `https://cdn.tailwindcss.com` failed to load, every page load raised
  `ReferenceError: tailwind is not defined`. The assignment is now wrapped
  in `if (window.tailwind) { ... }`. With the synchronous CDN script in
  `<head>`, behaviour is identical when the CDN loads; when it does not,
  the page is already unstyled (see N1) and now fails without the error.
- **S4 — Monthly title update was silent for assistive technology.**
  `loadMonthlySchedule()` rewrites the `monthly-title` heading via
  `textContent`, but focus stays on the button and nothing announced the
  new month/year. The heading now carries `aria-live="polite"`.
- **S5 — Reduced-motion block missed the button transition.** F17 covered
  only `.widget-wrapper`. The block now also sets
  `#load-schedule-btn { transition: none; }`, so the button's
  `transition duration-150` colour fade is disabled under
  `prefers-reduced-motion: reduce` as well.
- **S6 — Favicon data URI carried literal spaces.** Spaces are not valid
  unencoded in a URI (browsers tolerate them in a quoted attribute, and the
  decoded SVG was verified well-formed first). All literal spaces in the
  href are now `%20`; the decoded SVG is byte-identical.

### Tests

Baseline re-run before any second-pass change:
`node --test tests/ember.test.mjs` → **20 tests, 20 pass, 0 fail**
(Node v24.21.0), `node --check service_worker.js` OK, manifest JSON valid.

New suite `tests/second-pass.test.mjs` (14 tests) pins S1–S6, including
behavioural tests that execute the real service worker and the real monthly
script in a `vm` against fake host objects (throwing `cache.put`, offline
navigation shell fallback, POST bypass, cross-origin no-cache, month/year
population and URL building, empty-selection guard):

- `node --test tests/ember.test.mjs tests/second-pass.test.mjs` →
  **34 tests, 34 pass, 0 fail.**
- `node --test tests/second-pass.test.mjs` alone → **14 tests, 14 pass.**
- `node --check service_worker.js` → syntax OK after the S1 edit.
- `python3 -m json.tool manifest.json` → valid (file unchanged this pass).
- Throwaway probes used during diagnosis (`/tmp/pass2_probe.py`,
  `/tmp/pass2_sw_probe.mjs`) were kept out of the tree; the durable
  versions of their checks live in `tests/second-pass.test.mjs`.

Live header probes repeated this pass (bounded `curl -I`, `--max-time 12`):
daily widget, special-days URL, and the monthly URL shape the page builds
all returned **200** with no `X-Frame-Options` or CSP frame restriction in
the returned headers; the manifest icon URL returned
`200 image/svg+xml` with `Access-Control-Allow-Origin: *`, so the
first-pass F18 declaration remains accurate.

### Found, not fixed (mechanism stated)

- **SN1 — `Inter` is named in the font stack but never loaded.** Search of
  `index.html` finds no webfont `<link>` and no `@font-face`; `Inter` only
  renders if the visitor happens to have it installed locally, otherwise
  the stack falls through to `sans-serif` (which is what renders today).
  Loading Inter for real means a new third-party network dependency —
  at odds with the offline shell goal (and N1) — while deleting the name
  would change rendering for users who do have it installed. Owner choice;
  left as-is.
- **SN2 — A failed monthly widget load cannot be detected from this page.**
  The title (and its new `aria-live` announcement, S4) updates on click,
  before the cross-origin iframe loads. An iframe `load` event also fires
  for error pages, and the cross-origin document cannot be inspected, so
  there is no reliable signal here to distinguish "schedule shown" from
  "widget failed". Detecting it would need widget-side cooperation.
  Restated as a limitation of the current design; not guessed at.
- **Restated from the first pass, unchanged:** N1 Tailwind Play CDN in
  production (same reasoning; S3 only removes the resulting console error
  when it fails); N2 server-side location inference and fixed frame
  heights; N3 no guessed `sandbox`/`referrerpolicy`; N5 third-party
  placeholder icons (re-verified live this pass, above); N6 no-JS empty
  selects, obsolete `scrolling="no"` retained, CRLF endings preserved.

### Checked and restated correct (new this pass)

- HTML structure parsed independently (Python `html.parser`): balanced
  tags, no stray or implicitly closed elements, no duplicate ids.
- First-pass month math and the empty-selection guard now have behavioural
  coverage (fake-DOM tests above), not only string contracts: 12 options
  valued 1–12, 11 years (±5), defaults are the current month/year captured
  once, and an empty month leaves `src` untouched.
- Service worker behaviours verified by execution: POST bypass,
  cross-origin responses fetched live and never stored, offline
  navigation shell fallback — in addition to the S1 fix.
- Select focus indication: `focus:border-primary` alone is 2.54:1, but it
  is supplementary — the `focus:ring-emerald-600` ring (3.77:1) carries
  the indicator and passes the 3:1 non-text requirement. The `gray-300`
  input border (1.47:1) is not the sole identifier of the selects, which
  have adjacent text labels and native control rendering.

### Unverified (plainly)

- **Still no browser rendering** (no emulator, per instructions, and no
  headless-browser pass): visual layout, widget fit, Tailwind runtime
  styling, screen-reader announcement of the new `aria-live` region, and
  PWA install/offline behaviour in a real browser remain unverified.
  The service worker tests use fake Cache/fetch host APIs under Node
  `vm`, which verify the worker's logic but not real-browser behaviour.
- Contrast ratios remain computed values (WCAG formula), independently
  recomputed this pass, not measured in a browser.
- Live endpoint checks were header-level (`curl -I`) only; widget content
  and location correctness were not rendered.

## Third targeted pass (Ember, 2026-12-15)

Scope: targeted themes only — clean-checkout buildability, README
accuracy, prayer-time correctness a user could hit. Pass 1–2 changes were
read and not redone; the one pass-2 item revisited is its month-handling
assumption, overturned by live evidence below (T1) and disclosed. No
files deleted; `service_worker.js` and `manifest.json` untouched this
pass. `index.html` edits preserved its shipped CRLF line endings
(verified with `file`). Nothing committed; this tree has no `.git`.

### Fixes applied

- **T1 — Monthly widget showed the wrong month (off by one, every
  selection).** The page sent the 1-indexed select value as the endpoint
  `month` parameter, but the live `printmonthlyprayer` endpoint expects a
  0-indexed month. Evidence (live GETs, 2026-12-15): `month=12&year=2026`
  returned a “January 2027” table, `month=3&year=2027` returned “April
  2027”, while `month=11&year=2026` returned December 2026 whose 15th row
  (Tue, 6 Rajab, Fajr 06:37 AM) matches the daily widget for Dec 15, 2026.
  Mapping 0=January … 11=December held for every value probed
  (0, 1, 2, 3, 11, 12), with and without `calendarType`, and December
  itself rolled into next January at `month=12`. So the default click
  showed January 2027 times under a “December 2026” heading. Fix (one
  expression): `loadMonthlySchedule()` now sends
  `month: selectedMonth - 1`; the select values and heading text are
  unchanged, and the stale `// API expects 1-indexed month` comment in
  `populateDropdowns()` was corrected. Post-fix chain verified live:
  URLs built by the real script (Dec 2026 → `month=11`, Jan 2027 →
  `month=0`, Mar 2027 → `month=2`) each returned 200 with a table header
  matching the page title. Edge years in the dropdown (±5) also verified
  live under the corrected mapping (March 2021 and March 2031).
- **T2 — No README in the tree.** A clean checkout (and the repo landing
  page) gave no way to know this is a no-build static site, how to serve
  it, or how to run the tests. Added `README.md` stating exactly that:
  serve with any static server (`python3 -m http.server 8000`), the
  explicit-file `node --test` command, the file list, and the runtime
  external services (islamicfinder.org widgets, Tailwind Play CDN,
  placehold.co icons). Every claim in it was verified this pass (serve
  probe and test runs below).

### Tests

Baseline before any third-pass change: `node --test
tests/ember.test.mjs tests/second-pass.test.mjs` → **20 + 14 = 34 tests,
34 pass, 0 fail** (Node v24.21.0); also passes when invoked from outside
the repo directory (test paths resolve via `import.meta.url`).

New `tests/third-pass.test.mjs` (3 tests), written before the fix:
pre-fix result **1 pass, 2 fail** (month mapping sent `'1'` where `'0'`
was required; `README.md` missing). It pins the select→API month
conversion for January/March/December (boundaries included), the README
run/test documentation, and that every local file referenced by
`index.html`, the service-worker registration, and the precache list
exists in the tree.

One pre-existing pass-2 assertion was corrected with the fix: “monthly
script builds the widget URL” expected API `month=3` for a March
selection; it pinned pass 1’s unverified “options are 1–12 for the API”
assumption, which the live probes above disprove. It now expects
`month=2`, with a comment citing T1.

Post-fix: `node --test tests/ember.test.mjs tests/second-pass.test.mjs
tests/third-pass.test.mjs` → **37 tests, 37 pass, 0 fail.**
`node --check service_worker.js` OK (unchanged). `python3 -m json.tool
manifest.json` valid (unchanged). Clean-checkout serve probe (shipped
files only, in-process static server): `/`, `/index.html`,
`/manifest.json`, `/service_worker.js` all 200 with correct content
types — before and after the fix. Throwaway probes kept out of the tree:
`/tmp/pass3_e2e_probe.mjs` (drives the real monthly script) and its
output `/tmp/pass3_urls.txt`.

### Found, not fixed (mechanism stated)

- **TN1 — Location is inferred by islamicfinder, not chosen on this
  page (restates pass-1 N2).** All three widgets returned “Anderson,
  United States” for this machine’s egress IP; the page sends no location
  parameter. A user whose IP geolocation is wrong (or behind a VPN)
  therefore sees another place’s times with no way to correct it here.
  Adding a location picker is a new feature outside the targeted
  themes; the README now says the widget infers location.
- **TN2 — Daily and monthly widgets can differ by a minute on the same
  day.** For Dec 15, 2026 the daily widget showed Sunrise 07:57 AM /
  Dhuhr 12:39 PM; the monthly table showed 07:58 AM / 12:40 PM (Fajr
  agreed at 06:37 AM). Both tables come from islamicfinder endpoints;
  this page computes no times, so there is nothing here to reconcile
  without replacing the widgets (redesign, out of scope).
- **Restated, unchanged:** pass-1 N1 (Tailwind Play CDN in production),
  N5 (third-party placeholder manifest icons; re-verified live this pass:
  200 `image/svg+xml`), N6 (no-JS empty selects, retained
  `scrolling="no"`, CRLF endings), and pass-2 SN1/SN2 (unloaded `Inter`
  name in the font stack; monthly load failure undetectable cross-origin).

### Checked and restated correct (new this pass)

- Daily widget content is sane for today: “Tuesday, Dec 15, 2026 …
  6th Rajab, 1448h” with all six times; Dec 15, 2026 is a Tuesday.
- Special-days widget lists future dates with correct weekdays
  (e.g. Monday, Feb 8, 2027 = 1st Ramadan 1448h).
- No `X-Frame-Options`/CSP frame restriction on any of the three widget
  responses (live GET headers); all returned 200.
- Clean checkout needs no build and no install: the only local files are
  `index.html`, `manifest.json`, `service_worker.js` (plus tests/docs),
  and every reference among them resolves (pinned by test).

### Unverified (plainly)

- **Still no browser rendering** (no emulator per instructions, and no
  headless-browser pass): visual layout, monthly widget fit at its fixed
  1200px height, Tailwind runtime styling, PWA install prompt, and
  offline behaviour in a real browser remain unverified. Live checks
  were HTTP GETs of the widget HTML (headers and table content), not
  rendered iframes; the month mapping is proven from the returned table
  headers/rows, not from a screenshot.
- Tests were run only on Node v24.21.0 on this machine; other Node
  versions (the headers claim ≥18) were not exercised.
- Whether islamicfinder’s location inference is correct for any given
  user was not (and cannot be) verified from here.
