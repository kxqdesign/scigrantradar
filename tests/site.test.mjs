import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

// On a fresh checkout before `npm run build`, generate the gitignored SEO/GEO pages without modifying tracked index.html.
if (!fs.existsSync('site/llms.txt')) {
  execFileSync(process.execPath, ['scripts/build-seo.mjs', '--skip-index'], { stdio: 'inherit' });
}

const html = fs.readFileSync('site/index.html', 'utf8');
const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.md', '.yml', '.yaml', '.svg', '.txt', '']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    // Dot-folders other than .github hold local tool settings, not project files.
    if (entry.name === 'node_modules' || (entry.name.startsWith('.') && entry.isDirectory() && entry.name !== '.github')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out); else out.push(full);
  }
  return out;
}

test('every local file the page refers to exists', () => {
  const matchHtml = fs.readFileSync('site/match/index.html', 'utf8');
  const refs = [
    ...[...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]),
    ...[...matchHtml.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]),
  ];
  for (const css of fs.readdirSync('site').filter(f => f.endsWith('.css'))) {
    refs.push(...[...fs.readFileSync(path.join('site', css), 'utf8').matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => m[1]));
  }
  const local = refs.filter(ref => !/^(https?:|data:|mailto:)/.test(ref));
  assert.ok(local.length > 10);
  for (const ref of local) {
    const rel = ref.replace(/^\//, '');
    const target = rel === '' ? 'site/index.html' : path.join('site', rel);
    assert.ok(fs.existsSync(target), 'missing: ' + ref);
  }
});

test('no file under site/ is left unreferenced by accident', () => {
  const matchHtml = fs.readFileSync('site/match/index.html', 'utf8');
  const scripts = new Set([
    ...[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1].replace(/^\//, '')),
    ...[...matchHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1].replace(/^\//, '')),
  ]);
  const queue = [...scripts];
  while (queue.length) {
    const file = queue.pop();
    const full = path.join('site', file);
    if (!fs.existsSync(full)) continue;
    const src = fs.readFileSync(full, 'utf8');
    for (const [, imported] of src.matchAll(/\b(?:import|export)\b[^'"]*?\bfrom\s+['"]\.\/([^'"]+\.js)['"]/g)) {
      if (!scripts.has(imported)) {
        scripts.add(imported);
        queue.push(imported);
      }
    }
  }
  for (const file of fs.readdirSync('site').filter(f => f.endsWith('.js'))) assert.ok(scripts.has(file), 'unused script: ' + file);
});

test('the page talks to static files only', () => {
  for (const file of walk('site').filter(f => /\.(js|html)$/.test(f))) {
    const source = fs.readFileSync(file, 'utf8');
    // Official external funder URLs in static HTML (e.g. zjnsf.kjt.zj.gov.cn/.../api/...) are outbound links, not site backends.
    const checked = file.endsWith('.html') ? source.replace(/https?:\/\/[^\s"'<>]+/g, '') : source;
    assert.doesNotMatch(checked, /\/api\/|\/mcp\b/, file);
  }
  const app = fs.readFileSync('site/app.js', 'utf8');
  assert.match(app, /fetch\('data\/opportunities\.json'\)/);
  // The log is read as the build's short summary, or in full where no build has run.
  assert.ok(app.includes("dataFile('data/update-summary.json').catch(()=>dataFile('data/update-log.json'))"));
});

test('nothing refers to the previous host, payment code or any vendor-specific tooling', () => {
  // The words are assembled so that this file does not match itself.
  const words = ['open' + 'ai', 'chat' + 'gpt', 'oai' + '-', 'ali' + 'pay', 'co' + 'dex', 'appg' + 'prj_', 'anth' + 'ropic', 'clau' + 'de'];
  const pattern = new RegExp(words.join('|'), 'i');
  for (const file of walk('.')) {
    if (path.basename(file) === 'OFL.txt' || !TEXT.has(path.extname(file))) continue;
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), pattern, file);
    assert.doesNotMatch(file, pattern, 'file name: ' + file);
  }
});

test('the site carries its new name', () => {
  assert.match(html, /<title>科研基金雷达[^<]*SciGrant Radar[^<]*<\/title>/);
  assert.match(html, /<strong>科研基金雷达<\/strong><small>SCIGRANT RADAR<\/small>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/scigrantradar\.com\/">/);
  for (const file of walk('site').filter(f => /\.(js|html|css)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /研究机会雷达|RESEARCH RADAR/, file);
  }
});

test('the 63 original records were carried over unchanged', () => {
  const records = JSON.parse(fs.readFileSync('site/data/opportunities.json', 'utf8'));
  const log = JSON.parse(fs.readFileSync('site/data/update-log.json', 'utf8'));
  // Until the first data update lands, the file must be byte-identical to the migrated original.
  if (log.runs.length === 1) {
    assert.equal(records.length, 63);
    const hash = crypto.createHash('sha256').update(fs.readFileSync('site/data/opportunities.json')).digest('hex');
    assert.equal(hash, '2d56d0a4a6b25bce69dadc8cafd8742f7d9428dade388244d84d674f3444b891');
  }
  assert.ok(records.length >= 63);
});

test('local favourites and preferences keep their storage key and shape', () => {
  const app = fs.readFileSync('site/app.js', 'utf8');
  assert.ok(app.includes("KEY='china-research-radar-v1'") || app.includes("KEY = 'china-research-radar-v1'"));
  assert.ok(app.includes('JSON.stringify({saved,checks,preferences,preferencesVersion:4})'));
});

test('the logo is small enough to load quickly', () => {
  assert.ok(fs.statSync('site/assets/radar-star.png').size < 100 * 1024);
});

test('links shared elsewhere get a preview card', () => {
  assert.match(html, /<meta property="og:title" content="[^"]+">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/scigrantradar\.com\/assets\/share-card\.png">/);
  assert.ok(fs.existsSync('site/assets/share-card.png'));
});

test('unknown addresses get a not-found page that leads home', () => {
  const page = fs.readFileSync('site/404.html', 'utf8');
  assert.match(page, /<a href="\/">/);
  // It can be served from any path, so everything it loads must be root-relative.
  for (const [, ref] of page.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(ref.startsWith('/'), ref);
});

test('first-time visitors land on a list, not on the settings form', () => {
  const app = fs.readFileSync('site/app.js', 'utf8');
  assert.match(app, /view='national'/);
  assert.doesNotMatch(app, /timer,view='settings'/);
  assert.match(html, /id="setup-hint"/);
});

test('browsers are told to check for new versions of every file', () => {
  const lines = fs.readFileSync('site/_headers', 'utf8').split(/\r?\n/).filter(line => line && !line.startsWith('#'));
  assert.equal(lines[0], '/*');
  assert.ok(lines.slice(1).includes('  Cache-Control: no-cache'));
});

test('the data licence is stated on the page, in the repository and to machines', () => {
  const deed = 'https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans';
  assert.ok(html.includes('<link rel="license" href="' + deed + '">'));
  const footer = html.match(/<p class="footer-license">.*?<\/p>/)?.[0] ?? '';
  assert.ok(footer.includes(deed));
  assert.match(footer, /CC BY-NC 4\.0/);
  assert.match(footer, /注明来源/);
  assert.match(footer, /scigrantradar\.com/);
  const licence = fs.readFileSync('LICENSE.md', 'utf8');
  assert.match(licence, /CC BY-NC 4\.0/);
  assert.match(licence, /creativecommons\.org\/licenses\/by-nc\/4\.0\/legalcode/);
  assert.match(fs.readFileSync('README.md', 'utf8'), /\[LICENSE\.md\]\(LICENSE\.md\)/);
});

test('search engines are invited in and pointed at the sitemap', () => {
  const robots = fs.readFileSync('site/robots.txt', 'utf8').split(/\r?\n/).filter(line => line && !line.startsWith('#'));
  assert.deepEqual(robots, ['User-agent: *', 'Allow: /', 'Sitemap: https://scigrantradar.com/sitemap.xml']);
  const sitemap = fs.readFileSync('site/sitemap.xml', 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const canonical = html.match(/<link rel="canonical" href="([^"]+)">/)[1];
  // The homepage canonical address must be first, followed by generated hub, matcher, and grant pages.
  assert.equal(locs[0], canonical);
  assert.ok(locs.includes('https://scigrantradar.com/match/'), 'sitemap missing /match/');
  assert.ok(locs.includes('https://scigrantradar.com/en/match/'), 'sitemap missing /en/match/');
  assert.ok(locs.length > 280, 'expected sitemap to list hub and grant pages, got ' + locs.length);
});
