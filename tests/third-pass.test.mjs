// Third targeted pass tests (zero dependencies; Node built-in test runner).
// Run from the repo root:
//   node --test tests/ember.test.mjs tests/second-pass.test.mjs tests/third-pass.test.mjs
// Pins the pass-3 fixes, found by probing the live islamicfinder monthly
// endpoint (2026-12-15): its `month` parameter is 0-indexed
// (0=January ... 11=December; month=12 rolls over to next January), while
// the page's <select> values are 1-indexed. Also pins a README that
// documents running/serving and testing from a clean checkout, and that
// every local file referenced by the shipped pages exists in the tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const html = read('index.html');
const sw = read('service_worker.js');
const manifest = JSON.parse(read('manifest.json'));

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
    navigator: {},
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  docListeners.DOMContentLoaded();
  return byId;
}

test('monthly widget URL converts the 1-indexed select value to the API 0-indexed month', () => {
  // Live evidence (2026-12-15): month=0&year=2027 -> January 2027,
  // month=2&year=2027 -> March 2027, month=11&year=2026 -> December 2026
  // (its 15th row matched the daily widget for Tue Dec 15, 2026).
  const cases = [
    ['1', '2027', '0', 'January 2027'],
    ['3', '2027', '2', 'March 2027'],
    ['12', '2026', '11', 'December 2026'],
  ];
  for (const [month, year, apiMonth, titleMonth] of cases) {
    const byId = makePage();
    byId['month-select'].value = month;
    byId['year-select'].value = year;
    byId['load-schedule-btn'].listeners.click();
    const url = new URL(byId['monthly-prayer-iframe'].src);
    assert.equal(url.searchParams.get('month'), apiMonth, `select month=${month}`);
    assert.equal(url.searchParams.get('year'), year);
    assert.equal(byId['monthly-title'].textContent, `Monthly Prayer Times (${titleMonth})`);
  }
});

test('README documents how to serve the site and run the tests from a clean checkout', () => {
  const readme = read('README.md');
  assert.ok(readme.includes('python3 -m http.server'), 'static serve command');
  assert.ok(readme.includes('node --test'), 'test command');
  assert.ok(readme.includes('tests/ember.test.mjs'), 'test files named');
  assert.ok(readme.includes('islamicfinder.org'), 'widget data source named');
  assert.ok(/no build step/i.test(readme), 'states there is no build step');
});

test('every local file referenced by the shipped site exists in a clean checkout', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  const local = refs.filter((r) => !r.startsWith('http') && !r.startsWith('data:'));
  for (const ref of local) {
    assert.ok(existsSync(new URL(`../${ref}`, import.meta.url)), `referenced file exists: ${ref}`);
  }
  assert.ok(local.includes('manifest.json'), 'manifest linked');
  const register = html.match(/register\('([^']+)'\)/);
  assert.ok(register, 'service worker registration found');
  assert.ok(existsSync(new URL(`../${register[1]}`, import.meta.url)), 'registered worker exists');
  const precache = [...sw.matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.ok(precache.length > 0, 'precache entries found');
  for (const entry of precache) {
    const target = entry === './' ? 'index.html' : entry.slice(2);
    assert.ok(existsSync(new URL(`../${target}`, import.meta.url)), `precached file exists: ${entry}`);
  }
  assert.equal(manifest.start_url, '.', 'start_url is relative (subpath-safe)');
});
