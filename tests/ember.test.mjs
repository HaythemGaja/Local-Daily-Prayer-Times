// Contract tests for the Ember perfecting pass (zero dependencies; Node >= 18).
// Run from the repo root:  node --test tests/ember.test.mjs
// These pin the shipped files' observable contracts: PWA wiring, relative
// precache paths, no empty iframe src, init timing, focus visibility, and
// syntax/JSON validity. They do not render the page in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const html = read('index.html');
const sw = read('service_worker.js');
const manifest = JSON.parse(read('manifest.json'));

test('manifest is linked and theme-color meta matches the manifest', () => {
  assert.ok(html.includes('<link rel="manifest" href="manifest.json">'));
  assert.ok(html.includes(`<meta name="theme-color" content="${manifest.theme_color}">`));
});

test('inline SVG favicon is present (no /favicon.ico 404)', () => {
  assert.ok(html.includes('rel="icon"'));
  assert.ok(html.includes('data:image/svg+xml'));
});

test('service worker is registered with a relative, feature-detected call', () => {
  assert.ok(html.includes("'serviceWorker' in navigator"));
  assert.ok(html.includes("navigator.serviceWorker.register('service_worker.js')"));
});

test('monthly iframe has no empty src attribute', () => {
  assert.ok(!html.includes('src=""'));
});

test('monthly iframe title carries no hardcoded location', () => {
  assert.ok(!html.toLowerCase().includes('bloomington'));
  assert.ok(html.includes('title="monthly-prayer-times"'));
});

test('current date is captured exactly once', () => {
  assert.equal((html.match(/new Date\(\)/g) || []).length, 1);
  assert.ok(html.includes('const now = new Date();'));
});

test('controls initialize on DOMContentLoaded, not window.onload', () => {
  assert.ok(html.includes("addEventListener('DOMContentLoaded'"));
  assert.ok(!html.includes('window.onload ='));
});

test('loadMonthlySchedule guards against empty selection', () => {
  assert.ok(html.includes('if (!selectedMonth || !selectedYear || !monthName)'));
});

test('load button is an explicit non-submit button', () => {
  assert.match(html, /<button type="button" id="load-schedule-btn"/);
});

test('keyboard focus is visible on both selects and the button', () => {
  assert.ok((html.match(/focus:ring-2/g) || []).length >= 3);
  assert.ok(html.includes('focus:ring-emerald-600'));
});

test('content is wrapped in a main landmark', () => {
  assert.ok(html.includes('<main '));
  assert.ok(html.includes('</main>'));
});

test('below-fold special-days iframe is lazy and uses the canonical URL', () => {
  assert.ok(html.includes('specialislamicdays/" loading="lazy"'));
});

test('hover motion respects prefers-reduced-motion', () => {
  assert.ok(html.includes('@media (prefers-reduced-motion: reduce)'));
});

test('every inline script block parses as JavaScript', () => {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(blocks.length >= 2);
  for (const code of blocks) assert.doesNotThrow(() => new Function(code));
});

test('service worker parses as JavaScript', () => {
  assert.doesNotThrow(() => new Function(sw));
});

test('service worker precaches relative same-origin URLs only', () => {
  const block = sw.match(/const urlsToCache = \[([\s\S]*?)\];/)[1];
  const entries = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.length > 0);
  for (const entry of entries) assert.ok(entry.startsWith('./'), entry);
  assert.ok(!sw.includes('cdn.tailwindcss.com'));
  assert.ok(!block.includes('http'));
});

test('service worker has an update path and guards its fetch handler', () => {
  assert.ok(sw.includes('islamic-dashboard-cache-v2'));
  assert.ok(sw.includes('self.skipWaiting()'));
  assert.ok(sw.includes('caches.delete'));
  assert.ok(sw.includes('self.clients.claim()'));
  assert.ok(sw.includes("request.method !== 'GET'"));
  assert.ok(sw.includes("request.mode === 'navigate'"));
  assert.ok(sw.includes("request.destination === 'document'"));
  assert.ok(sw.includes('url.origin === self.location.origin'));
});

test('service worker caching is per-URL and cannot void the whole shell', () => {
  assert.ok(sw.includes('Promise.allSettled'));
});

test('manifest is valid with required members and honest icon declarations', () => {
  for (const key of ['name', 'short_name', 'start_url', 'display', 'icons']) {
    assert.ok(key in manifest, key);
  }
  assert.ok(manifest.icons.length > 0);
  for (const icon of manifest.icons) {
    assert.equal(icon.type, 'image/svg+xml');
    assert.equal(icon.sizes, 'any');
  }
});

test('no credentials or private keys in the shipped files', () => {
  const all = `${html}\n${sw}\n${read('manifest.json')}`;
  assert.ok(!/private key|api[_-]?key|secret[_-]?key/i.test(all));
});
