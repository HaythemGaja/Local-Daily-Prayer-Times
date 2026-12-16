// Fourth-pass tests: performance and accessibility (zero dependencies).
// Run from the repo root:
//   node --test tests/ember.test.mjs tests/second-pass.test.mjs tests/third-pass.test.mjs tests/fourth-pass.test.mjs
// Pins the pass-4 fix and checked invariants: preconnect hints for the two
// origins fetched on every load (Tailwind CDN script, islamicfinder widget
// iframes) so connection setup overlaps parsing instead of serializing
// before first byte; the install-time-only icon origin is deliberately not
// preconnected. Also pins that no raw `outline: none` CSS ships: the load
// button's Tailwind `focus:outline-none` utility compiles (verified in the
// CDN JS this pass) to `outline: 2px solid transparent`, which forced-colors
// mode recolours to Highlight — a raw `outline: none` would remove that
// focus indicator for forced-colors keyboard users.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const html = read('index.html');

test('preconnect hints warm both load-time third-party origins', () => {
  assert.ok(html.includes('<link rel="preconnect" href="https://cdn.tailwindcss.com">'));
  assert.ok(html.includes('<link rel="preconnect" href="https://www.islamicfinder.org">'));
});

test('preconnect hints sit in the head before the blocking Tailwind script', () => {
  const hints = [...html.matchAll(/<link rel="preconnect" href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(hints.sort(), [
    'https://cdn.tailwindcss.com',
    'https://www.islamicfinder.org',
  ]);
  const lastHint = html.lastIndexOf('rel="preconnect"');
  const scriptAt = html.indexOf('<script src="https://cdn.tailwindcss.com">');
  assert.ok(lastHint > -1 && scriptAt > -1 && lastHint < scriptAt);
});

test('no raw outline:none ships that would strip forced-colors focus', () => {
  assert.ok(!/outline\s*:\s*none/.test(html));
});
