# Islamic Dashboard — Local Daily Prayer Times

A static page showing daily prayer times, upcoming special Islamic days,
and a monthly prayer schedule on demand. The widgets are served by
islamicfinder.org; this page does not calculate prayer times itself and
does not choose a location — the widget infers the location (IP/cookie).

## Run it from a clean checkout

There is no build step and nothing to install. Serve the directory with
any static file server, for example:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/> in a browser. Serving over http(s)
(rather than opening the file directly) is also what lets the PWA
service worker register and the offline shell work.

## Tests

Zero-dependency tests using Node's built-in runner (Node 18 or later;
verified on Node v24.21.0):

```sh
node --test tests/ember.test.mjs tests/second-pass.test.mjs tests/third-pass.test.mjs
```

## Files

- `index.html` — the page and its inline scripts/styles
- `manifest.json` — PWA manifest (icons hosted at placehold.co)
- `service_worker.js` — offline shell cache
- `tests/` — contract/behaviour tests for the page and service worker

## External services used at runtime

- www.islamicfinder.org — daily widget, special-days widget, and the
  monthly schedule loaded when you click “Load Schedule”
- cdn.tailwindcss.com — Tailwind CSS (Play CDN)
- placehold.co — manifest icon images

Network access is required for the widgets and styling to load.
