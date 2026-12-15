// Second fresh-eyes pass tests (zero dependencies; Node built-in test runner).
// Run from the repo root:
//   node --test tests/ember.test.mjs tests/second-pass.test.mjs
// Pins the second-pass fixes: AA contrast classes, the guarded Tailwind
// config, aria-live on the monthly title, reduced-motion coverage of the
// button transition, a strictly encoded favicon data URI, and — behaviourally,
// by running the real service worker and the real monthly script against
// fake host objects — that a cache.put() failure can no longer reject a
// successful network response.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const html = read('index.html');
const swCode = read('service_worker.js');

test('heading span and subtitle use AA-passing text colors', () => {
  // emerald-700 on secondary #f3f4f6 = 4.98:1 (large text needs 3:1);
  // gray-600 on secondary = 6.87:1 (normal text needs 4.5:1).
  assert.ok(html.includes('<span class="text-emerald-700">Islamic</span>'));
  assert.ok(!html.includes('<span class="text-primary">Islamic</span>'));
  assert.ok(html.includes('<p class="text-lg text-gray-600">'));
  assert.ok(!html.includes('text-gray-500'));
});

test('load button uses AA-passing background in base and hover states', () => {
  // White on emerald-700 = 5.48:1; white on emerald-800 (hover) = 7.68:1.
  assert.ok(html.includes('bg-emerald-700 text-white'));
  assert.ok(html.includes('hover:bg-emerald-800'));
  assert.ok(!html.includes('bg-primary text-white'));
  assert.ok(!html.includes('hover:bg-emerald-600'));
});

test('Tailwind config assignment is guarded against a failed CDN load', () => {
  assert.ok(html.includes('if (window.tailwind) {'));
  assert.ok(html.includes('tailwind.config = {'));
});

test('monthly title announces updates to assistive technology', () => {
  assert.match(html, /<h2[^>]*id="monthly-title"[^>]*aria-live="polite"/);
});

test('reduced-motion block also disables the button transition', () => {
  const block = html.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n {8}\}/);
  assert.ok(block, 'reduced-motion block found');
  assert.ok(block[1].includes('#load-schedule-btn'));
  assert.ok(block[1].includes('transition: none'));
});

test('favicon data URI has no literal spaces and decodes to SVG', () => {
  const href = html.match(/rel="icon" href="(data:image\/svg\+xml,[^"]+)"/)[1];
  assert.ok(!href.includes(' '), 'no literal spaces');
  const decoded = decodeURIComponent(href.split(',')[1]);
  assert.ok(decoded.startsWith('<svg'));
  assert.ok(decoded.includes("fill='#10b981'"));
});

// --- Service worker behaviour (real worker code against fake host APIs) ---

const ORIGIN = 'https://example.test';

function makeSWEnv({ putThrows = false, fetchOk = true } = {}) {
  const handlers = {};
  const store = new Map();
  const putCalls = [];
  const errors = [];
  const norm = (key) => {
    const s = typeof key === 'string' ? key : key.url;
    return new URL(s, `${ORIGIN}/service_worker.js`).href;
  };
  const cache = {
    add: async (url) => { store.set(norm(url), { fromCache: url }); },
    match: async (key) => store.get(norm(key)),
    put: async (req, res) => {
      putCalls.push(req.url);
      if (putThrows) throw new TypeError('Invalid response: Vary * not allowed');
      store.set(norm(req), res);
    },
  };
  const netResponse = { ok: fetchOk, tag: 'network', clone() { return this; } };
  const sandbox = {
    console: { error: (...args) => errors.push(args.join(' ')), log() {}, warn() {} },
    URL,
    location: { origin: ORIGIN },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: async () => { if (!fetchOk) throw new TypeError('network down'); return netResponse; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  sandbox.self = sandbox;
  sandbox.addEventListener = (type, fn) => { handlers[type] = fn; };
  vm.createContext(sandbox);
  vm.runInContext(swCode, sandbox);
  return { handlers, store, putCalls, errors, netResponse };
}

async function dispatchFetch(env, request) {
  let promise;
  env.handlers.fetch({ request, respondWith(p) { promise = p; } });
  return promise;
}

test('SW: a cache.put failure cannot reject a successful network response', async () => {
  const env = makeSWEnv({ putThrows: true });
  const req = { method: 'GET', url: `${ORIGIN}/manifest.json`, mode: 'cors', destination: '' };
  const res = await dispatchFetch(env, req);
  assert.equal(res, env.netResponse);
  assert.ok(env.errors.some((e) => e.includes('Failed to cache response')));
});

test('SW: a successful same-origin GET is returned and cached', async () => {
  const env = makeSWEnv({});
  const req = { method: 'GET', url: `${ORIGIN}/manifest.json`, mode: 'cors', destination: '' };
  const res = await dispatchFetch(env, req);
  assert.equal(res, env.netResponse);
  assert.equal(env.store.get(`${ORIGIN}/manifest.json`), env.netResponse);
});

test('SW: non-GET requests bypass the fetch handler', async () => {
  const env = makeSWEnv({});
  const promise = await dispatchFetch(env, {
    method: 'POST', url: `${ORIGIN}/submit`, mode: 'cors', destination: '',
  });
  assert.equal(promise, undefined);
});

test('SW: cross-origin GET is fetched live and never cached', async () => {
  const env = makeSWEnv({});
  const req = { method: 'GET', url: 'https://cdn.tailwindcss.com/', mode: 'cors', destination: 'script' };
  const res = await dispatchFetch(env, req);
  assert.equal(res, env.netResponse);
  assert.deepEqual(env.putCalls, []);
});

test('SW: offline top-level navigation falls back to the cached shell', async () => {
  const env = makeSWEnv({ fetchOk: false });
  env.store.set(`${ORIGIN}/index.html`, { tag: 'shell' });
  const req = { method: 'GET', url: `${ORIGIN}/some/page`, mode: 'navigate', destination: 'document' };
  const res = await dispatchFetch(env, req);
  assert.equal(res.tag, 'shell');
});

// --- Monthly widget script behaviour (real script against a fake DOM) ---

function makePage() {
  const makeEl = () => ({
    children: [],
    value: '',
    textContent: '',
    src: '',
    listeners: {},
    appendChild(child) { this.children.push(child); },
    addEventListener(type, fn) { this.listeners[type] = fn; },
  });
  const byId = {};
  for (const id of ['month-select', 'year-select', 'load-schedule-btn', 'monthly-prayer-iframe', 'monthly-title']) {
    byId[id] = makeEl();
  }
  const docListeners = {};
  const document = {
    getElementById: (id) => byId[id],
    createElement: () => ({ value: '', textContent: '' }),
    addEventListener: (type, fn) => { docListeners[type] = fn; },
  };
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const code = blocks.find((b) => b.includes('populateDropdowns'));
  assert.ok(code, 'monthly script block found');
  const sandbox = {
    console,
    URLSearchParams,
    document,
    window: { addEventListener() {} },
    navigator: {}, // no serviceWorker: registration branch stays inert
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { byId, docListeners };
}

test('monthly script populates 12 months and 11 years, defaults to today', () => {
  const { byId, docListeners } = makePage();
  docListeners.DOMContentLoaded();
  const months = byId['month-select'].children;
  assert.equal(months.length, 12);
  assert.equal(months[0].textContent, 'January');
  assert.equal(months[11].textContent, 'December');
  assert.equal(String(months[11].value), '12'); // API month is 1-indexed
  const years = byId['year-select'].children;
  const now = new Date();
  assert.equal(years.length, 11);
  assert.equal(String(years[0].value), String(now.getFullYear() - 5));
  assert.equal(String(years[10].value), String(now.getFullYear() + 5));
  assert.equal(String(byId['month-select'].value), String(now.getMonth() + 1));
  assert.equal(String(byId['year-select'].value), String(now.getFullYear()));
});

test('monthly script builds the widget URL and title on click', () => {
  const { byId, docListeners } = makePage();
  docListeners.DOMContentLoaded();
  byId['month-select'].value = '3';
  byId['year-select'].value = '2027';
  byId['load-schedule-btn'].listeners.click();
  const url = new URL(byId['monthly-prayer-iframe'].src);
  assert.equal(url.origin + url.pathname, 'https://www.islamicfinder.org/prayer-times/printmonthlyprayer/');
  // Endpoint month is 0-indexed (pass 3, live-verified): select March (3) -> API month=2.
  assert.equal(url.searchParams.get('month'), '2');
  assert.equal(url.searchParams.get('year'), '2027');
  assert.equal(url.searchParams.get('timeInterval'), 'month');
  assert.equal(url.searchParams.get('calendarType'), 'Gregorian');
  assert.equal(byId['monthly-title'].textContent, 'Monthly Prayer Times (March 2027)');
});

test('monthly script ignores a click with an empty selection (no undefined month)', () => {
  const { byId, docListeners } = makePage();
  docListeners.DOMContentLoaded();
  byId['month-select'].value = '';
  byId['load-schedule-btn'].listeners.click();
  assert.equal(byId['monthly-prayer-iframe'].src, '');
  assert.equal(byId['monthly-title'].textContent, '');
});
