import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

if (!fs.existsSync('site/llms.txt')) {
  execFileSync(process.execPath, ['scripts/build-seo.mjs', '--skip-index'], { stdio: 'inherit' });
}

const source = fs.readFileSync('site/lang.js', 'utf8');
const context = vm.createContext({});
vm.runInContext(source, context);
const { browserLanguage, decide } = context.SiteLanguage;
const plain = value => JSON.parse(JSON.stringify(value));

const ORIGIN = 'https://scigrantradar.com';
const visit = overrides => ({
  pageLang: 'zh', pathname: '/', search: '', hash: '', origin: ORIGIN, referrer: '',
  stored: null, languages: ['en-US'], userAgent: 'Mozilla/5.0 Chrome/140', ...overrides,
});

test('English is assumed only without any Chinese, Chinese only when it comes first', () => {
  assert.equal(browserLanguage(['zh-CN', 'en']), 'zh');
  assert.equal(browserLanguage(['zh-Hans-CN']), 'zh');
  assert.equal(browserLanguage(['zh']), 'zh');
  assert.equal(browserLanguage(['en-US', 'zh-TW']), null, 'reads both: leave them where they are');
  assert.equal(browserLanguage(['en-GB', 'zh-Hans-CN']), null);
  assert.equal(browserLanguage(['en-GB']), 'en');
  assert.equal(browserLanguage(['de-DE', 'fr']), 'en');
  assert.equal(browserLanguage([]), null);
  assert.equal(browserLanguage([undefined]), null);
  assert.equal(browserLanguage(undefined), null);
});

test('a first visit to the bare root address follows the browser language', () => {
  assert.deepEqual(plain(decide(visit({}))), { action: 'redirect', to: '/en/' });
  assert.deepEqual(plain(decide(visit({ referrer: 'https://www.google.com/' }))), { action: 'redirect', to: '/en/' });
  assert.equal(decide(visit({ languages: ['zh-CN'] })), null);
  assert.equal(decide(visit({ languages: [] })), null, 'an unknown browser language changes nothing');
  for (const pathname of ['/', '/en/', '/open/', '/en/open/']) {
    const pageLang = pathname.startsWith('/en/') ? 'en' : 'zh';
    assert.equal(decide(visit({ pathname, pageLang, languages: ['en-GB', 'zh-Hans-CN'] })), null, 'a bilingual reader is never moved or prompted: ' + pathname);
  }
});

test('a remembered choice always beats the browser language', () => {
  assert.equal(decide(visit({ stored: 'zh' })), null);
  assert.deepEqual(plain(decide(visit({ stored: 'en', languages: ['zh-CN'] }))), { action: 'redirect', to: '/en/' });
  assert.equal(decide(visit({ stored: 'zh', pageLang: 'en', pathname: '/en/' })), null, 'no notice once a choice exists');
  assert.deepEqual(plain(decide(visit({ stored: 'fr' }))), { action: 'redirect', to: '/en/' }, 'a damaged stored value is ignored');
});

test('addresses someone asked for explicitly are never redirected', () => {
  const suggestEn = { action: 'suggest', lang: 'en' };
  assert.deepEqual(plain(decide(visit({ hash: '#o=erc-starting-grant' }))), suggestEn, 'shared record link');
  assert.deepEqual(plain(decide(visit({ search: '?utm_source=x' }))), suggestEn, 'campaign link');
  assert.deepEqual(plain(decide(visit({ pathname: '/open/' }))), suggestEn, 'deep page from a search result');
  assert.deepEqual(plain(decide(visit({ pageLang: 'en', pathname: '/en/', languages: ['zh-CN'] }))), { action: 'suggest', lang: 'zh' });
});

test('moving around inside the site neither redirects nor nags', () => {
  assert.equal(decide(visit({ referrer: ORIGIN + '/en/' })), null, 'clicked through to the Chinese home');
  assert.equal(decide(visit({ pathname: '/open/', referrer: ORIGIN + '/grant/x/' })), null);
  assert.deepEqual(plain(decide(visit({ referrer: ORIGIN + '.evil.example/' }))), { action: 'redirect', to: '/en/' }, 'look-alike hosts are not this site');
});

test('crawlers and link-preview fetchers always get the page they asked for', () => {
  for (const userAgent of [
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)',
    'Mozilla/5.0 (Linux; Android 6.0.1) Chrome/140.0 Mobile Safari/537.36 (compatible; GoogleOther)',
    'Mozilla/5.0 (compatible; Baiduspider/2.0)',
    'Mozilla/5.0 (compatible; 360Spider)',
    'Sogou web spider/4.0',
    'Mozilla/5.0 (compatible; bingbot/2.0)',
    'facebookexternalhit/1.1',
    'Mozilla/5.0 HeadlessChrome/140.0',
  ]) {
    assert.equal(decide(visit({ userAgent })), null, userAgent);
    assert.equal(decide(visit({ userAgent, pathname: '/open/' })), null, userAgent);
  }
});

test('loading the script outside a browser does not throw', () => {
  assert.doesNotThrow(() => vm.runInContext(source, vm.createContext({})));
});

// --- Generated markup -----------------------------------------------------------------

const read = rel => fs.readFileSync(path.join('site', rel), 'utf8');
const menuOf = html => {
  const match = /<details class="lang-menu" data-lang-menu>.*?<\/details>/s.exec(html);
  assert.ok(match, 'page has no language menu');
  return match[0];
};
const altLink = menu => {
  const match = /<a href="([^"]+)" hreflang="([^"]+)" lang="[^"]+" data-lang="(zh|en)"( data-lang-exact)?>/.exec(menu);
  assert.ok(match, 'menu has no link to the other language');
  return { href: match[1], hreflang: match[2], lang: match[3], exact: Boolean(match[4]) };
};

test('both interactive radars carry the menu, load its script and style, and point at each other', () => {
  for (const [rel, script, style, expected] of [
    ['index.html', 'lang.js', 'lang.css', { href: 'en/', hreflang: 'en', lang: 'en', exact: true }],
    ['en/index.html', '/lang.js', '/lang.css', { href: '/', hreflang: 'zh-CN', lang: 'zh', exact: true }],
  ]) {
    const html = read(rel);
    assert.ok(html.includes(`<script src="${script}"></script>`), rel + ' loads lang.js before rendering');
    assert.ok(html.includes(`<link rel="stylesheet" href="${style}">`), rel + ' loads lang.css');
    assert.deepEqual(altLink(menuOf(html)), expected);
    assert.doesNotMatch(html, /class="lang-switch"/, rel + ' still has the old switch');
  }
});

test('each language is named in its own script, in the same order on every page', () => {
  for (const rel of ['index.html', 'en/index.html', 'open/index.html', 'en/open/index.html']) {
    const names = [...menuOf(read(rel)).matchAll(/<li><(?:a|span)[^>]*>([^<]+)</g)].map(m => m[1]);
    assert.deepEqual(names, ['简体中文', 'English'], rel);
  }
});

test('static pages switch to the same page in the other language', () => {
  assert.deepEqual(altLink(menuOf(read('open/index.html'))), { href: '/en/open/', hreflang: 'en', lang: 'en', exact: true });
  assert.deepEqual(altLink(menuOf(read('en/open/index.html'))), { href: '/open/', hreflang: 'zh-CN', lang: 'zh', exact: true });
  assert.deepEqual(altLink(menuOf(read('en/about/index.html'))), { href: '/about/', hreflang: 'zh-CN', lang: 'zh', exact: true });
  const translated = Object.keys(JSON.parse(read('data/i18n/en.json')));
  const id = translated[0];
  assert.deepEqual(altLink(menuOf(read(`grant/${id}/index.html`))), { href: `/en/grant/${id}/`, hreflang: 'en', lang: 'en', exact: true });
  assert.deepEqual(altLink(menuOf(read(`en/grant/${id}/index.html`))), { href: `/grant/${id}/`, hreflang: 'zh-CN', lang: 'zh', exact: true });
});

test('every exact switch target exists and switches back to where it came from', () => {
  const pages = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'index.html') pages.push(full);
    }
  })('site');
  assert.ok(pages.length > 200);
  const urlOf = file => '/' + path.relative('site', path.dirname(file)).split(path.sep).join('/').replace(/^$/, '').replace(/([^/])$/, '$1/');
  const fileOf = url => path.join('site', url, 'index.html');
  let exact = 0;
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    if (!html.includes('data-lang-menu')) continue;
    const link = altLink(menuOf(html));
    const here = urlOf(file);
    const target = new URL(link.href, ORIGIN + here).pathname;
    assert.ok(fs.existsSync(fileOf(target)), `${here} switches to a missing page: ${target}`);
    if (!link.exact) {
      assert.match(target, /^\/(en\/)?$/, `${here} falls back to something other than a home page`);
      continue;
    }
    exact++;
    const back = altLink(menuOf(fs.readFileSync(fileOf(target), 'utf8')));
    assert.equal(new URL(back.href, ORIGIN + target).pathname, here, `${target} does not switch back to ${here}`);
  }
  assert.ok(exact > 200);
});

test('a page without a translation says so and falls back to the other home page', () => {
  const menu = menuOf(read('national/index.html'));
  assert.deepEqual(altLink(menu), { href: '/en/', hreflang: 'en', lang: 'en', exact: false });
  assert.match(menu, /此页暂无英文版/);
});

test('language is no longer mixed into the main navigation or repeated in the page body', () => {
  for (const rel of ['open/index.html', 'en/open/index.html', 'about/index.html']) {
    const html = read(rel);
    const nav = /<nav class="top-nav".*?<\/nav>/s.exec(html)[0];
    assert.doesNotMatch(nav, />EN<|>中文<|hreflang/, rel);
    assert.doesNotMatch(/<main.*?<\/main>/s.exec(html)[0], /hreflang=/, rel);
  }
});

test('browser tab titles separate their parts with a vertical bar, never a dash', () => {
  const id = Object.keys(JSON.parse(read('data/i18n/en.json')))[0];
  for (const rel of ['index.html', 'en/index.html', 'open/index.html', 'en/open/index.html', 'country/uk/index.html',
    'en/category/postdoc/index.html', `grant/${id}/index.html`, `en/grant/${id}/index.html`]) {
    const title = /<title>([^<]*)<\/title>/.exec(read(rel))[1];
    assert.doesNotMatch(title, / [—–-] |｜/, rel + ': ' + title);
    assert.match(title, / \| /, rel + ': ' + title);
  }
});
