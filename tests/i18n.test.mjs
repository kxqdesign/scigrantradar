import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { validateTranslations } from '../scripts/validate.mjs';

if (!fs.existsSync('site/en/llms.txt')) {
  execFileSync(process.execPath, ['scripts/build-seo.mjs', '--skip-index'], { stdio: 'inherit' });
}

const ORIGIN = 'https://scigrantradar.com';
const records = JSON.parse(fs.readFileSync('site/data/opportunities.json', 'utf8'));
const enDict = JSON.parse(fs.readFileSync('site/data/i18n/en.json', 'utf8'));
const enIds = Object.keys(enDict);
const enHtml = fs.readFileSync('site/en/index.html', 'utf8');

function element() {
  const state = {
    value: '', textContent: '', innerHTML: '', title: '', id: '',
    hidden: false, checked: false, disabled: false, open: false,
    dataset: {}, style: {}, options: [], children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  };
  return new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === 'symbol') return undefined;
      if (key === 'querySelectorAll') return () => [];
      if (['querySelector', 'closest', 'appendChild', 'cloneNode'].includes(key)) return () => element();
      return () => undefined;
    },
    set(target, key, value) { target[key] = value; return true; },
  });
}

function loadEnPage({ hash = '', pathname = '/en/' } = {}) {
  const scripts = [...enHtml.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const found = new Map();
  const lookup = selector => { if (!found.has(selector)) found.set(selector, element()); return found.get(selector); };
  lookup('#load-error').hidden = true;
  const body = element();
  const document = {
    documentElement: { lang: 'en' },
    title: 'SciGrant Radar',
    body,
    activeElement: null,
    querySelector: lookup,
    getElementById: id => lookup('#' + id),
    querySelectorAll: () => [],
    createElement: () => element(),
    addEventListener() {},
  };
  const files = {
    '/data/opportunities.json': 'site/data/opportunities.json',
    '/data/i18n/en.json': 'site/data/i18n/en.json',
    '/data/update-log.json': 'site/data/update-log.json',
  };
  const storage = new Map();
  const sandbox = {
    document, console, URL, Intl, Date, JSON, Promise, Map, Set, Math,
    location: { hostname: 'scigrantradar.com', origin: ORIGIN, pathname, search: '', hash, replace() {} },
    history: { replaceState() {} },
    navigator: {},
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    CSS: { escape: value => String(value) },
    setTimeout: () => 0, clearTimeout() {},
    scrollY: 0, scrollTo() {}, addEventListener() {},
    fetch: async url => {
      if (!files[url]) throw new Error('unexpected request: ' + url);
      return { ok: true, json: async () => JSON.parse(fs.readFileSync(files[url], 'utf8')) };
    },
  };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  for (const file of scripts) {
    const resolved = file.startsWith('/') ? path.join('site', file.slice(1)) : path.resolve('site/en', file);
    vm.runInContext(fs.readFileSync(resolved, 'utf8'), context, { filename: file });
  }
  const run = code => vm.runInContext(code, context);
  return { run, lookup, storage };
}

const cardsIn = markup => (markup.match(/<article class="card/g) || []).length;

test('English interactive radar loads curated English records and draws every destination view and layout', async () => {
  // Works identically whether opened at /en or /en/ thanks to root-relative paths
  const { run, lookup } = loadEnPage({ pathname: '/en' });
  await run('recordsLoaded');
  assert.equal(run('SITE_LANG'), 'en');
  assert.equal(lookup('#load-error').hidden, true);
  assert.equal(run('data.length'), enIds.length);
  assert.equal(run('view'), 'all');
  assert.ok(cardsIn(lookup('#cards').innerHTML) > 0);
  assert.match(lookup('#result-count').textContent, new RegExp('· ' + enIds.length + ' opportunities$'));

  const destViews = ['uk', 'germany', 'europe', 'singapore', 'north-america', 'apac-global'];
  let totalByDest = 0;
  for (const view of ['all', ...destViews]) {
    for (const layout of ['timeline', 'list', 'cards']) {
      run(`view=${JSON.stringify(view)};layout=${JSON.stringify(layout)};render()`);
      const count = run('scopeRows().length');
      assert.ok(count > 0, view + ' should have opportunities');
      const drawn = cardsIn(lookup('#cards').innerHTML);
      if (layout === 'timeline') assert.ok(drawn >= count, `${view}/${layout} drew ${drawn} < ${count}`);
      else assert.equal(drawn, count, `${view}/${layout}`);
    }
    if (destViews.includes(view)) totalByDest += run('scopeRows().length');
  }
  assert.equal(totalByDest, enIds.length, 'destination views partition all curated English records');
  assert.match(lookup('#cards').innerHTML, /href="\/en\/grant\/[^"]+\/"/);
});

test('English share link opens its record in the all view', async () => {
  const sampleId = 'erc-consolidator-2027';
  const { run, lookup } = loadEnPage({ hash: '#o=' + sampleId });
  await run('recordsLoaded');
  assert.equal(run('view'), 'all');
  assert.ok(lookup('#cards').innerHTML.includes(`data-opportunity="${sampleId}"`));
});

test('English schedule and timeline produce natural English date wording', () => {
  const ctx = vm.createContext({ document: { documentElement: { lang: 'en' } } });
  vm.runInContext(
    ['i18n.js', 'geography.js', 'schedule.js', 'timeline.js'].map(f => fs.readFileSync('site/' + f, 'utf8')).join('\n')
    + '\nglobalThis.api={withSchedule,statusLine,datesText,nodeLine,timelineEvents};',
    ctx
  );
  const { withSchedule, statusLine, datesText, nodeLine, timelineEvents } = ctx.api;
  const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const d = withSchedule({
    id: 'sample', name: 'Sample Fellowship', status: 'upcoming',
    opensOn: '2026-11-26', date: '2026-11-26', deadline: '2026-12-07', deadlineTime: '17:00 CET', dateLabel: 'Test',
  }, '2026-11-10');
  assert.equal(plain(statusLine(d, '2026-11-10')), 'Opens Nov 26 → Closes Dec 7 17:00 CET · in 16 days');
  assert.equal(datesText(d), 'Opens Nov 26, 2026 → Closes Dec 7, 2026 17:00 CET');
  const openD = withSchedule({ ...d, phase: undefined }, '2026-11-26');
  assert.equal(plain(statusLine(openD, '2026-11-26')), 'Opened Nov 26 → Closes Dec 7 17:00 CET · 11 days left');
  const ev = timelineEvents([openD]).events[0];
  assert.equal(plain(nodeLine(ev, '2026-11-26')), '11 days left · Opened Nov 26');
});

test('English grant detail pages, hubs, mutual hreflang, and GEO feeds have no stray Chinese or Chinese-only links', () => {
  for (const id of enIds) {
    const enPagePath = path.join('site', 'en', 'grant', id, 'index.html');
    const enMdPath = path.join('site', 'en', 'grant', id, 'index.md');
    assert.ok(fs.existsSync(enPagePath), 'missing EN grant HTML: ' + id);
    assert.ok(fs.existsSync(enMdPath), 'missing EN grant MD: ' + id);
    const enPage = fs.readFileSync(enPagePath, 'utf8');
    assert.ok(enPage.includes(`<link rel="canonical" href="${ORIGIN}/en/grant/${id}/">`));
    assert.ok(enPage.includes(`hreflang="zh-CN" href="${ORIGIN}/grant/${id}/"`));
    const zhPage = fs.readFileSync(path.join('site', 'grant', id, 'index.html'), 'utf8');
    assert.ok(zhPage.includes(`hreflang="en" href="${ORIGIN}/en/grant/${id}/"`));
  }

  for (const rel of [
    'en/open/index.html',
    'en/deadlines/index.html',
    'en/sources/index.html',
    'en/about/index.html',
    'en/country/uk/index.html',
    'en/country/germany/index.html',
    'en/country/europe/index.html',
    'en/country/singapore/index.html',
    'en/country/north-america/index.html',
    'en/country/apac-global/index.html',
    'en/category/postdoc/index.html',
    'en/audience/postdoc/index.html',
  ]) {
    assert.ok(fs.existsSync(path.join('site', rel)), 'missing EN hub: ' + rel);
  }

  // Ensure /en/index.html contains no Chinese characters other than the language menu's "简体中文" entry
  const cjkTokens = [...enHtml.matchAll(/[\u4e00-\u9fff]+/g)].map(m => m[0]);
  assert.deepEqual([...new Set(cjkTokens)], ['简体中文']);

  assert.match(fs.readFileSync('site/en/llms.txt', 'utf8'), /SciGrant Radar \(English Edition\)/);
  assert.match(fs.readFileSync('site/en/llms-full.txt', 'utf8'), /https:\/\/scigrantradar\.com\/en\/grant\//);
  assert.match(fs.readFileSync('site/en/feed.xml', 'utf8'), /xml:lang="en"/);
  const ics = fs.readFileSync('site/en/calendar.ics', 'utf8');
  assert.match(ics, /PRODID:-\/\/SciGrant Radar\/\/scigrantradar\.com\/\/EN/);
  assert.match(ics, /BEGIN:VEVENT\r\n/);
});

test('validateTranslations enforces complete, clean English translations', () => {
  assert.deepEqual(validateTranslations({ records, translations: enDict, lang: 'en' }), []);

  const missingOverseas = { ...enDict };
  const overseasId = 'erc-consolidator-2027';
  delete missingOverseas[overseasId];
  assert.ok(validateTranslations({ records, translations: missingOverseas, lang: 'en' }).some(e => e.includes('[i18n:missing-overseas]')));

  const withUnknown = { ...enDict, 'does-not-exist': enDict[overseasId] };
  assert.ok(validateTranslations({ records, translations: withUnknown, lang: 'en' }).some(e => e.includes('[i18n:unknown-id]')));

  const withChinese = { ...enDict, [overseasId]: { ...enDict[overseasId], summary: '未翻译的摘要' } };
  assert.ok(validateTranslations({ records, translations: withChinese, lang: 'en' }).some(e => e.includes('[i18n:untranslated]')));

  const badSourceLabels = { ...enDict, [overseasId]: { ...enDict[overseasId], sourceLabels: [] } };
  assert.ok(validateTranslations({ records, translations: badSourceLabels, lang: 'en' }).some(e => e.includes('[i18n:source-labels]')));
});
