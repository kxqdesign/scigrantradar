// Zero-dependency static SEO & GEO generator for scigrantradar.com.
// Reads site/data/opportunities.json, site/data/sources.json, and site/data/update-log.json,
// then generates crawlable static pages, JSON-LD, sitemap.xml, llms.txt, llms-full.txt,
// feed.xml (Atom), calendar.ics (iCalendar), and pre-rendered HTML sections in site/index.html.
//
// Usage:
//   node scripts/build-seo.mjs
//   node scripts/build-seo.mjs --today=2026-11-28
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_DIR = path.join(ROOT, 'site');
const ORIGIN = 'https://scigrantradar.com';
const SITE_NAME = '科研基金雷达';
const SITE_NAME_EN = 'SciGrant Radar';
const LICENSE_URL = 'https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans';
const LICENSE_URL_EN = 'https://creativecommons.org/licenses/by-nc/4.0/';
const REPO_URL = 'https://github.com/kxqdesign/scigrantradar';
const AUTHOR_URL = 'https://kxqdesign.com/';
const SHARE_IMAGE = `${ORIGIN}/assets/share-card.png`;

const todayArg = process.argv.find(a => a.startsWith('--today='))?.slice('--today='.length);
const SKIP_INDEX = process.argv.includes('--skip-index');
const TODAY = todayArg && /^\d{4}-\d{2}-\d{2}$/.test(todayArg)
  ? todayArg
  : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });

// Reuse site/i18n.js, site/geography.js, site/schedule.js and site/record-links.js directly so status, dates, and labels match app.js 1:1.
const sharedContext = vm.createContext({ Date, Intl, Math, Object, Array, String, Number, RegExp });
const {
  withSchedule, datesText, PHASE, scopeLabel, countryTab, AREAS, seriesKey, icsEvents, icsCalendar, reportUrl, NEW_PROGRAMME_URL, runSummary,
  localizeRecord, labelScope, labelCategory, labelAudience, labelPhase, labelDiscipline, enDestKey, enDestGroup, EN_DEST_LABELS,
} = vm.runInContext(
  ['i18n.js', 'geography.js', 'schedule.js', 'record-links.js'].map(f => fs.readFileSync(path.join(SITE_DIR, f), 'utf8')).join('\n')
  + '\n;({ withSchedule, datesText, PHASE, scopeLabel, countryTab, AREAS, seriesKey, icsEvents, icsCalendar, reportUrl, NEW_PROGRAMME_URL, runSummary, localizeRecord, labelScope, labelCategory, labelAudience, labelPhase, labelDiscipline, enDestKey, enDestGroup, EN_DEST_LABELS })',
  sharedContext,
);

const rawRecords = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'data', 'opportunities.json'), 'utf8'));
const enI18nPath = path.join(SITE_DIR, 'data', 'i18n', 'en.json');
const enDict = fs.existsSync(enI18nPath) ? JSON.parse(fs.readFileSync(enI18nPath, 'utf8')) : {};
const sourcesList = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'data', 'sources.json'), 'utf8'));
const updateLog = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'data', 'update-log.json'), 'utf8'));
const guidesDir = path.join(SITE_DIR, 'data', 'guides');
const guides = fs.existsSync(guidesDir)
  ? fs.readdirSync(guidesDir)
      .filter(f => f.endsWith('.json'))
      .sort()
      .map(f => JSON.parse(fs.readFileSync(path.join(guidesDir, f), 'utf8')))
  : [];

const runs = Array.isArray(updateLog.runs) ? updateLog.runs : [];
const latestRunDate = runs[0]?.date || TODAY;
const latestRunIso = runs[0]?.at || `${TODAY}T00:00:00.000Z`;
const icsStamp = latestRunIso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

const PRIORITY = { open: 0, upcoming: 1, verify: 2, closed: 3 };

// site/data/update-summary.json: what the page shows of each run. The full log stays the record of what was checked.
fs.writeFileSync(path.join(SITE_DIR, 'data', 'update-summary.json'), JSON.stringify({ runs: runs.map(runSummary) }) + '\n');
const DISCIPLINE_LABEL = { natural: '自然科学', social: '社会科学（含人文）' };
const DISCIPLINE_LABEL_EN = { natural: 'Natural Sciences & Engineering', social: 'Social Sciences & Humanities' };
const PHASE_EN = { open: 'Open', soon: 'Closing Soon', upcoming: 'Upcoming', verify: 'To Verify', closed: 'Closed' };

const records = rawRecords
  .map(d => withSchedule(d, TODAY))
  .sort((a, b) =>
    PRIORITY[a.status] - PRIORITY[b.status]
    || (a.nextDate || '9999-99-99').localeCompare(b.nextDate || '9999-99-99')
    || a.id.localeCompare(b.id)
  );

const enRecords = rawRecords
  .filter(d => Object.hasOwn(enDict, d.id))
  .map(d => withSchedule(localizeRecord(d, enDict, 'en'), TODAY))
  .sort((a, b) =>
    PRIORITY[a.status] - PRIORITY[b.status]
    || (a.nextDate || '9999-99-99').localeCompare(b.nextDate || '9999-99-99')
    || a.id.localeCompare(b.id)
  );

const roundsBySeries = new Map();
for (const d of records) {
  const key = seriesKey(d);
  if (!roundsBySeries.has(key)) roundsBySeries.set(key, []);
  roundsBySeries.get(key).push(d);
}
for (const list of roundsBySeries.values()) {
  const when = x => x.closing || x.opening || '';
  list.sort((a, b) => when(b).localeCompare(when(a)) || b.id.localeCompare(a.id));
}

const guideBySeries = new Map(guides.map(g => [g.series, g]));
const guidesByHub = new Map();
for (const g of guides) {
  for (const hub of g.hubs || []) {
    if (!guidesByHub.has(hub)) guidesByHub.set(hub, []);
    guidesByHub.get(hub).push(g);
  }
}

// site/data/guides-index.json: lightweight series -> guide path map for interactive homepage cards.
fs.writeFileSync(
  path.join(SITE_DIR, 'data', 'guides-index.json'),
  JSON.stringify(Object.fromEntries(guides.map(g => [g.series, `guides/${g.slug}/`]))) + '\n'
);

const CATEGORY_SLUGS = {
  '科研基金': { slug: 'fund', en: 'Research Grants', desc: '国家级、省市级与交叉学科科研基金项目汇总，含申请资格、资助额度与历年截止时间。' },
  '青年人才': { slug: 'talent', en: 'Early-Career Talent Programs', desc: '面向青年学者、高校青年教师与科研骨干的人才托举及青年科学基金项目目录。' },
  '博士后': { slug: 'postdoc', en: 'Postdoctoral Fellowships', desc: '国内外博士后科研资助、创新人才支持计划与海外知名博士后奖学金汇总。' },
  '交流合作': { slug: 'exchange', en: 'Academic Exchange & Collaboration', desc: '双边与多边国际科研合作、访问学者、联合培养及学术交流资助项目。' },
  '国际资助': { slug: 'international', en: 'International Research Funding', desc: '海外基金会、多国科研机构及跨国研究资助项目，标注中国及国际申请人资格。' },
  '指南征集': { slug: 'call', en: 'Call for Proposals & Guidelines', desc: '基金委及各科技主管部门的项目指南建议征集与重点方向意见征集通知。' },
  '专家机会': { slug: 'expert', en: 'Expert & Reviewer Opportunities', desc: '国内外科研机构评审专家库、项目评估与学术顾问招募机会。' },
};

const PROVINCE_SLUGS = {
  '江苏': 'jiangsu',
  '浙江': 'zhejiang',
  '上海': 'shanghai',
  '北京': 'beijing',
  '广东': 'guangdong',
  '安徽': 'anhui',
  '陕西': 'shaanxi',
  '湖北': 'hubei',
  '四川': 'sichuan',
  '黑龙江': 'heilongjiang',
  '湖南': 'hunan',
  '辽宁': 'liaoning',
  '山东': 'shandong',
  '福建': 'fujian',
  '重庆': 'chongqing',
  '天津': 'tianjin',
  '河南': 'henan',
  '江西': 'jiangxi',
  '吉林': 'jilin',
  '云南': 'yunnan',
  '广西': 'guangxi',
  '河北': 'hebei',
  '山西': 'shanxi',
  '内蒙古': 'neimenggu',
  '海南': 'hainan',
  '贵州': 'guizhou',
  '西藏': 'xizang',
  '甘肃': 'gansu',
  '青海': 'qinghai',
  '宁夏': 'ningxia',
  '新疆': 'xinjiang',
  '香港': 'hong-kong',
  '澳门': 'macao',
  '台湾': 'taiwan',
};

const CITY_SLUGS = {
  '南京': 'nanjing', '苏州': 'suzhou', '无锡': 'wuxi', '常州': 'changzhou',
  '杭州': 'hangzhou', '宁波': 'ningbo', '温州': 'wenzhou',
  '广州': 'guangzhou', '深圳': 'shenzhen', '韶关': 'shaoguan',
  '合肥': 'hefei', '西安': 'xian', '武汉': 'wuhan', '成都': 'chengdu',
  '哈尔滨': 'harbin', '长沙': 'changsha', '沈阳': 'shenyang', '大连': 'dalian',
  '济南': 'jinan', '青岛': 'qingdao', '福州': 'fuzhou', '厦门': 'xiamen',
  '郑州': 'zhengzhou', '南昌': 'nanchang', '长春': 'changchun', '昆明': 'kunming', '南宁': 'nanning',
  '石家庄': 'shijiazhuang', '太原': 'taiyuan', '呼和浩特': 'huhehaote', '海口': 'haikou', '贵阳': 'guiyang',
  '拉萨': 'lasa', '兰州': 'lanzhou', '西宁': 'xining', '银川': 'yinchuan', '乌鲁木齐': 'wulumuqi',
};

const COUNTRY_HUBS = [
  { key: '英国', slug: 'uk', name: '英国科研基金与博士后项目', en: 'United Kingdom Grants & Fellowships', desc: '英国皇家学会、UKRI、Wellcome 等面向中国及国际研究者的科研基金、博士后与访问资助汇总。' },
  { key: '德国', slug: 'germany', name: '德国科研基金与博士后项目', en: 'Germany Grants & Fellowships', desc: '洪堡基金会、DFG、DAAD 等德国科研资助、青年团队及博士后奖学金目录。' },
  { key: '欧洲', slug: 'europe', name: '欧洲（含欧盟与欧陆各国）科研项目', en: 'Europe & EU Research Funding', desc: '欧盟 MSCA、ERC、EMBO 及瑞士、荷兰、法国、丹麦、瑞典等欧洲国家科研与博士后资助汇总。' },
  { key: '新加坡', slug: 'singapore', name: '新加坡科研基金与博士后项目', en: 'Singapore Research Grants & Fellowships', desc: '新加坡 NRF、A*STAR、MOE 等科研基金、青年学者与博士后机会汇总。' },
  { key: '美国', slug: 'us', name: '美国科研基金与博士后项目', en: 'United States Grants & Fellowships', desc: '美国 NSF、Sloan、Damon Runyon、LSRF 等科研基金、青年学者与博士后项目汇总。' },
  { key: '日本', slug: 'japan', name: '日本科研基金与博士后项目', en: 'Japan Grants & Fellowships', desc: '日本 JSPS、JST、RIKEN 等科研基金、博士后与访问研究项目汇总。' },
  { key: '其他', slug: 'other', name: '多国及其他境外科研项目', en: 'Multinational & Other Research Funding', desc: '加拿大、澳大利亚等地及 HFSP、Rufford 等跨国/多目的地科研基金与博士后奖学金汇总。' },
];

const AUDIENCE_HUBS = [
  { slug: 'master', name: '硕士生', match: ['硕士生'], desc: '面向在读硕士研究生开放的科研资助、野外研究基金及学术交流项目。' },
  { slug: 'phd', name: '博士生与应届博士', match: ['博士生', '应届博士'], desc: '适合在读博士生与应届毕业博士申请的奖学金、暑期科研、联合培养与博士后起步资助。' },
  { slug: 'postdoc', name: '博士后研究者', match: ['博士后'], desc: '适合在站及拟进站博士后申请的中国博士后科学基金、省市补贴及海外博士后奖学金。' },
  { slug: 'early-career', name: '青年研究者', match: ['青年研究者'], desc: '面向高校青年教师、助理教授与科研新锐的青年科学基金、青年人才托举与独立课题资助。' },
  { slug: 'faculty', name: '在职科研人员与团队负责人', match: ['在职科研人员', '团队负责人'], desc: '面向高校与科研院所在职研究者及 PI 的面上、重点、重大、国际合作及指南征集项目。' },
];

const GENERATED_DIRS = [
  'grant', 'guides', 'category', 'region', 'country', 'audience', 'deadlines',
  'open', 'national', 'overseas', 'hmt', 'sources', 'about', 'en',
];

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stripEndPeriod = s => String(s ?? '').replace(/[。.]+\s*$/, '');
const safeJsonLd = obj => JSON.stringify(obj).replace(/</g, '\\u003c');
const clip = (s, n = 155) => {
  const clean = String(s ?? '').replace(/\s+/g, ' ').trim();
  return clean.length <= n ? clean : clean.slice(0, n - 1).trimEnd() + '…';
};
const maxDate = items => {
  const dates = items.map(x => x.verified).filter(Boolean).sort();
  return dates.at(-1) || latestRunDate;
};

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeOut(relPath, content) {
  const full = path.join(SITE_DIR, relPath);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, content, 'utf8');
}

function statusBadgeHtml(d, en = false) {
  const label = en ? (PHASE_EN[d.phase] || d.phase) : (PHASE[d.phase] || d.status);
  return `<span class="badge badge-${esc(d.phase)}">${esc(label)}</span>`;
}

function breadcrumbJsonLd(crumbs) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, urlPath], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: urlPath.startsWith('http') ? urlPath : `${ORIGIN}${urlPath}`,
    })),
  };
}

function faqJsonLd(faqs) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}

// Language menu shared by every page: a globe button showing the current language, opening a
// list in which each language is written in its own script. `altHref` is the other-language
// address; `exact` says whether that is this same page (true) or, where the page has no
// translation, only the other edition's home page (false). Behaviour lives in site/lang.js.
function renderLangMenu({ isEnglish, altHref, exact = true }) {
  const check = '<svg class="lang-check" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';
  const note = exact
    ? ''
    : isEnglish
      ? '<small lang="en">No Chinese version of this page yet. Opens the Chinese home page.</small>'
      : '<small lang="zh-CN">此页暂无英文版，将前往英文首页。</small>';
  const item = (key, code, name) =>
    (key === 'en') === isEnglish
      ? `<li><span class="lang-current" lang="${code}" aria-current="true">${name}${check}</span></li>`
      : `<li><a href="${esc(altHref)}" hreflang="${code}" lang="${code}" data-lang="${key}"${exact ? ' data-lang-exact' : ''}>${name}${note}</a></li>`;
  return `<details class="lang-menu" data-lang-menu><summary><svg class="lang-globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5Z"/></svg><span class="lang-sr">${isEnglish ? 'Language: English' : '语言：简体中文'}</span><span class="lang-name" aria-hidden="true">${isEnglish ? 'English' : '简体中文'}</span><span class="lang-short" aria-hidden="true">${isEnglish ? 'EN' : '中文'}</span><svg class="lang-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary><ul class="lang-options">${item('zh', 'zh-CN', '简体中文')}${item('en', 'en', 'English')}</ul></details>`;
}

function renderShell({
  lang = 'zh-CN',
  title,
  description,
  canonicalPath,
  currentNav = '',
  breadcrumbs = [],
  bodyHtml,
  jsonLdGraph = [],
  extraHead = '',
  isEnglish = false,
}) {
  const canonicalUrl = `${ORIGIN}${canonicalPath}`;
  const navItems = isEnglish
    ? [
        ['/en/', 'Interactive Radar'],
        ['/en/open/', 'Open Calls'],
        ['/en/country/uk/', 'UK'],
        ['/en/country/europe/', 'Europe'],
        ['/en/country/germany/', 'Germany'],
        ['/en/deadlines/', 'Deadlines'],
        ['/en/about/', 'Methodology'],
      ]
    : [
        ['/', '交互式雷达'],
        ['/open/', '开放中'],
        ['/national/', '全国性'],
        ['/overseas/', '境外机会'],
        ['/deadlines/', '截止日历'],
        ['/sources/', '官方来源'],
        ['/about/', '核验说明'],
      ];

  // The page's own hreflang alternate is the single source of truth for "same page, other language".
  const altCode = isEnglish ? 'zh-CN' : 'en';
  const altMarker = `hreflang="${altCode}" href="${ORIGIN}`;
  const altAt = extraHead.indexOf(altMarker);
  const altPath = altAt === -1 ? '' : extraHead.slice(altAt + altMarker.length, extraHead.indexOf('"', altAt + altMarker.length));
  const langMenu = renderLangMenu({ isEnglish, altHref: altPath || (isEnglish ? '/' : '/en/'), exact: Boolean(altPath) });

  const crumbHtml = breadcrumbs.length
    ? `<nav class="breadcrumbs" aria-label="${isEnglish ? 'Breadcrumb' : '面包屑导航'}">${breadcrumbs
        .map(([label, href], i) =>
          i === breadcrumbs.length - 1
            ? `<span aria-current="page">${esc(label)}</span>`
            : `<a href="${esc(href)}">${esc(label)}</a><span aria-hidden="true">›</span>`
        )
        .join('')}</nav>`
    : '';

  const ldScript = jsonLdGraph.length
    ? `<script type="application/ld+json">${safeJsonLd({ '@context': 'https://schema.org', '@graph': jsonLdGraph })}</script>`
    : '';

  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<script src="/redirect.js"></script>
<script src="/lang.js"></script>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonicalUrl)}">
<link rel="license" href="${isEnglish ? LICENSE_URL_EN : LICENSE_URL}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" href="/assets/radar-star.png">
<link rel="apple-touch-icon" href="/assets/radar-star.png">
<link rel="alternate" type="application/atom+xml" title="${isEnglish ? `${SITE_NAME_EN} · Atom Feed` : `${SITE_NAME} · Atom Feed`}" href="${ORIGIN}${isEnglish ? '/en/feed.xml' : '/feed.xml'}">
<link rel="alternate" type="text/markdown" title="${SITE_NAME_EN} AI Summary" href="${ORIGIN}${isEnglish ? '/en/llms.txt' : '/llms.txt'}">
<meta name="theme-color" content="#182e31">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${isEnglish ? SITE_NAME_EN : `${SITE_NAME} · ${SITE_NAME_EN}`}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonicalUrl)}">
<meta property="og:image" content="${SHARE_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${isEnglish ? 'en_US' : 'zh_CN'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SHARE_IMAGE}">
${extraHead}
<link rel="stylesheet" href="/seo-pages.css">
<link rel="stylesheet" href="/lang.css">
${ldScript}
</head>
<body>
<a class="skip" href="#main">${isEnglish ? 'Skip to main content' : '跳到正文'}</a>
<header class="site-header">
  <div class="header-inner">
    <a class="brand" href="${isEnglish ? '/en/' : '/'}">
      <img src="/assets/radar-star.png" width="38" height="38" alt="${isEnglish ? SITE_NAME_EN : SITE_NAME}">
      <span class="brand-text"><strong>${isEnglish ? SITE_NAME_EN : SITE_NAME}</strong><small>${isEnglish ? 'RESEARCH FUNDING' : 'SCIGRANT RADAR'}</small></span>
    </a>
    <nav class="top-nav" aria-label="${isEnglish ? 'Primary navigation' : '顶部导航'}">
      ${navItems.map(([href, label]) => `<a href="${href}"${href === currentNav ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('')}
    </nav>
    ${langMenu}
  </div>
</header>
<main id="main" class="wrap">
${crumbHtml}
${bodyHtml}
</main>
<footer class="site-footer">
  <div class="footer-inner">
    <div class="footer-links">
      ${isEnglish ? `
      <a href="/en/">Interactive Radar</a>
      <a href="/en/open/">Open &amp; Upcoming</a>
      <a href="/en/country/uk/">UK</a>
      <a href="/en/country/germany/">Germany</a>
      <a href="/en/country/europe/">Europe</a>
      <a href="/en/country/singapore/">Singapore</a>
      <a href="/en/country/north-america/">North America</a>
      <a href="/en/deadlines/">Deadlines</a>
      <a href="/en/sources/">Official Sources</a>
      <a href="/en/about/">Methodology</a>
      <a href="/en/feed.xml">Atom Feed</a>
      <a href="/en/calendar.ics">Calendar (.ics)</a>
      <a href="/en/llms.txt">llms.txt</a>
      <a href="/" hreflang="zh-CN" lang="zh-CN" data-lang="zh">简体中文</a>
      <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">Open Data on GitHub</a>` : `
      <a href="/">交互式筛选首页</a>
      <a href="/open/">开放中项目</a>
      <a href="/national/">全国性项目</a>
      <a href="/overseas/">境外项目</a>
      <a href="/deadlines/">月度截止日历</a>
      <a href="/sources/">官方来源目录（${sourcesList.length}）</a>
      <a href="/about/">核验方法与更新记录</a>
      <a href="/en/" hreflang="en" lang="en" data-lang="en">English</a>
      <a href="/feed.xml">Atom 订阅</a>
      <a href="/calendar.ics">日历订阅 (.ics)</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub 开源数据</a>`}
    </div>
    <p class="footer-license">${isEnglish
      ? `Curated data is licensed under <a rel="license noopener noreferrer" href="${LICENSE_URL_EN}" target="_blank">CC BY-NC 4.0</a>: share and adapt non-commercially with attribution to &ldquo;SciGrant Radar&rdquo; and a link to <a href="${ORIGIN}/en/">scigrantradar.com</a>. Official funder notices always take precedence. Latest dataset check: ${esc(latestRunDate)}.`
      : `本站整理的数据采用 <a rel="license noopener noreferrer" href="${LICENSE_URL}" target="_blank">CC BY-NC 4.0</a> 许可：欢迎转载与引用，请注明来源“科研基金雷达”并链接 <a href="${ORIGIN}/">scigrantradar.com</a>，不得用于商业用途。项目日期与资格要求以各资助机构官方通知原文为准。最近全库核验：${esc(latestRunDate)}。`}</p>
  </div>
</footer>
</body>
</html>`;
}

function renderComparisonTable(items, { en = false } = {}) {
  if (!items.length) {
    return `<p class="meta-note">${en ? 'No opportunities currently listed in this section.' : '当前分类暂无收录项目。'}</p>`;
  }
  const rows = items.map(d => {
    const scope = en ? labelScope(d, 'en') : scopeLabel(d);
    const dateStr = datesText(d, en ? 'en' : 'zh');
    const grantHref = en ? `/en/grant/${esc(d.id)}/` : `/grant/${esc(d.id)}/`;
    const catLabel = en ? labelCategory(d.category, 'en') : d.category;
    const audLabel = en ? d.audience.map(a => labelAudience(a, 'en')).join(', ') : d.audience.join('、');
    return `<tr>
      <td>
        <a class="grant-link" href="${grantHref}">${esc(d.name)}</a>
        <span class="cell-muted">${esc(d.org)} · ${esc(scope)}</span>
      </td>
      <td>${esc(catLabel)}</td>
      <td>${esc(audLabel)}</td>
      <td>${esc(clip(d.support, 68))}</td>
      <td>${statusBadgeHtml(d, en)}<span class="cell-muted">${esc(dateStr)}</span></td>
      <td>${esc(d.verified)}</td>
    </tr>`;
  }).join('');

  return `<div class="table-wrap"><table class="data-table">
    <thead><tr>
      <th>${en ? 'Program & Funder' : '项目名称与发布机构'}</th>
      <th>${en ? 'Category' : '类型'}</th>
      <th>${en ? 'Audience' : '适用阶段'}</th>
      <th>${en ? 'Funding / Support' : '资助与支持'}</th>
      <th>${en ? 'Status & Dates' : '状态与时间'}</th>
      <th>${en ? 'Verified' : '核验日期'}</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function renderStatsStrip(items, { en = false } = {}) {
  const open = items.filter(d => d.status === 'open').length;
  const upcoming = items.filter(d => d.status === 'upcoming').length;
  const verify = items.filter(d => d.status === 'verify').length;
  const closed = items.filter(d => d.status === 'closed').length;
  return `<dl class="stats-strip">
    <div class="stat-box"><dt>${en ? 'Total Listed' : '收录总数'}</dt><dd>${items.length}</dd></div>
    <div class="stat-box is-open"><dt>${en ? 'Open Now' : '开放中'}</dt><dd>${open}</dd></div>
    <div class="stat-box"><dt>${en ? 'Upcoming' : '待开放'}</dt><dd>${upcoming}</dd></div>
    <div class="stat-box"><dt>${en ? 'To Verify' : '待核实'}</dt><dd>${verify}</dd></div>
    <div class="stat-box"><dt>${en ? 'Archived / Closed' : '已截止（历年参考）'}</dt><dd>${closed}</dd></div>
  </dl>`;
}

function renderFaqSection(faqs, heading = '常见问题') {
  return `<section class="section-card">
    <h2>${esc(heading)}</h2>
    <div class="faq-list">${faqs.map(([q, a]) => `<article class="faq-item"><h3>${esc(q)}</h3><p>${esc(a)}</p></article>`).join('')}</div>
  </section>`;
}

// Track all generated HTML pages for sitemap.xml
const sitemapEntries = [];
function renderRounds(d, all, en = false) {
  const key = seriesKey(d), when = x => x.closing || x.opening || '';
  const rounds = all.filter(x => seriesKey(x) === key).sort((a, b) => when(b).localeCompare(when(a)) || b.id.localeCompare(a.id));
  if (rounds.length < 2) return '';
  const cell = v => v ? `<time datetime="${v}">${v}</time>` : `<span class="cell-muted">${en ? 'Not confirmed' : '未核实'}</span>`;
  const rows = rounds.map(x => `<tr>
      <td>${x.id === d.id ? `<strong>${esc(x.name)}</strong><span class="cell-muted">${en ? 'This page' : '本页'}</span>` : `<a class="grant-link" href="${en ? '/en' : ''}/grant/${esc(x.id)}/">${esc(x.name)}</a>`}</td>
      <td>${cell(x.opening)}</td>
      <td>${cell(x.closing)}</td>
      <td>${statusBadgeHtml(x, en)}</td>
      <td>${esc(x.verified)}</td>
    </tr>`).join('');
  return `
  <section class="section-card">
    <h2>${en ? 'Rounds on Record' : '历年轮次参考'}</h2>
    <p class="meta-note">${en
      ? 'Confirmed official dates of every round of this programme on record, for planning. The dates of a round that has not been announced are never predicted.'
      : '本站已核实的同一项目各轮官方日期，可用来了解往年节奏。尚未公布的轮次不作预测，以官方通知为准。'}</p>
    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>${en ? 'Round' : '轮次'}</th><th>${en ? 'Opened' : '开放'}</th><th>${en ? 'Closed / closes' : '截止'}</th><th>${en ? 'Status' : '状态'}</th><th>${en ? 'Verified' : '核验日期'}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

function renderReportRow(d, en = false) {
  return `<p class="meta-note">${en ? 'Wrong, outdated or a broken link? Know a programme that is missing?' : '信息有误、官方通知已更新或链接失效？知道一个还没收录的项目？'}</p>
    <div class="cta-row">
      <a class="btn btn-secondary" href="${esc(reportUrl(d, en ? 'en' : 'zh'))}" target="_blank" rel="noopener noreferrer">${en ? 'Report a correction ↗' : '报告更正 ↗'}</a>
      <a class="btn btn-secondary" href="${esc(NEW_PROGRAMME_URL)}" target="_blank" rel="noopener noreferrer">${en ? 'Suggest a programme ↗' : '补充新项目 ↗'}</a>
    </div>
    <p class="meta-note">${en ? 'Both open a short form on GitHub with this programme already filled in. A GitHub account is needed and the report is public.' : '两者都会打开 GitHub 上的简短表单，本项目已自动填好。需要 GitHub 账号，提交内容公开可见。'}</p>`;
}

function registerUrl(urlPath, lastmod, priority = '0.7', changefreq = 'weekly') {
  sitemapEntries.push({ loc: `${ORIGIN}${urlPath}`, lastmod: lastmod || latestRunDate, priority, changefreq });
}

// Clean previously generated directories so removed slugs do not persist
for (const dir of GENERATED_DIRS) {
  fs.rmSync(path.join(SITE_DIR, dir), { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
// 1. Build 280 Individual Grant Detail Pages (/grant/<id>/index.html & .md)
// ---------------------------------------------------------------------------
function parentHubFor(d) {
  if (d.scope === 'overseas') {
    const tab = countryTab(d);
    const hub = COUNTRY_HUBS.find(c => c.key === tab) || COUNTRY_HUBS.at(-1);
    return [hub.name, `/country/${hub.slug}/`];
  }
  if (d.scope === 'hmt') return ['港澳台项目', '/hmt/'];
  if (d.scope === 'national') return ['全国性项目', '/national/'];
  const prov = d.jurisdiction?.province;
  if (prov && PROVINCE_SLUGS[prov]) return [`${prov}科研项目`, `/region/${PROVINCE_SLUGS[prov]}/`];
  return ['全国性项目', '/national/'];
}

function findRelated(d) {
  const scored = records
    .filter(x => x.id !== d.id)
    .map(x => {
      let score = 0;
      if (x.scope === d.scope) score += 3;
      if (d.jurisdiction?.province && x.jurisdiction?.province === d.jurisdiction.province) score += 5;
      if (d.jurisdiction?.country && x.jurisdiction?.country === d.jurisdiction.country) score += 4;
      if (x.category === d.category) score += 3;
      if (x.disciplines.some(v => d.disciplines.includes(v))) score += 1;
      if (x.status === 'open') score += 2;
      else if (x.status === 'upcoming') score += 1;
      return [score, x];
    })
    .sort((a, b) => b[0] - a[0] || PRIORITY[a[1].status] - PRIORITY[b[1].status])
    .slice(0, 6)
    .map(([, x]) => x);
  return scored;
}

for (const d of records) {
  const scope = scopeLabel(d);
  const dateSummary = datesText(d);
  const phaseLabel = PHASE[d.phase] || d.status;
  const disciplinesText = d.disciplines.map(v => DISCIPLINE_LABEL[v] || v).join('、');
  const audienceText = d.audience.join('、');
  const catInfo = CATEGORY_SLUGS[d.category];
  const [parentLabel, parentHref] = parentHubFor(d);

  const isOverseas = d.scope === 'overseas';
  const title = isOverseas
    ? `${d.name} | 申请资格、资助与截止日期 | ${SITE_NAME} ${SITE_NAME_EN}`
    : `${d.name}（${phaseLabel}）：申请条件、资助额度与截止时间 | ${SITE_NAME}`;

  const description = clip(
    `${d.org}发布（${scope} · ${d.category}），面向${audienceText}。时间状态：${dateSummary}。资助：${stripEndPeriod(d.support)}。资格：${d.eligibility} 核验日期：${d.verified}。`,
    160
  );

  const tldr = `<strong>${esc(d.name)}</strong>由 <strong>${esc(d.org)}</strong> 发布，属于${esc(scope)} · ${esc(d.category)}（${esc(disciplinesText)}），面向${esc(audienceText)}。当前状态为 <strong>${esc(phaseLabel)}</strong>（${esc(dateSummary)}）。资助/支持：${esc(stripEndPeriod(d.support))}。资料核验日期：${esc(d.verified)}。`;

  const faqs = [
    [
      `${d.name} 谁可以申请？有哪些资格与地域要求？`,
      `适用人群：${audienceText}。资格与限制：${d.eligibility} 地域要求：${d.geographyNote || '以官方项目指南及依托单位要求为准。'}`,
    ],
    [
      `${d.name} 的资助额度或支持形式是什么？`,
      `${d.support} 适用研究领域：${d.fields}。`,
    ],
    [
      `${d.name} 什么时候开放与截止？`,
      `当前状态：${phaseLabel}（${dateSummary}）。说明：${d.timeNote || d.dateLabel} 建议准备周期：${d.prep}。`,
    ],
    [
      `如何开始准备申请 ${d.name}？`,
      `${d.next} 申报前请直接查阅官方通知（最近核验于 ${d.verified}），并向本单位科研管理或博士后管理部门确认内部截止时间。`,
    ],
  ];

  const breadcrumbs = [
    ['首页', '/'],
    [parentLabel, parentHref],
    ...(catInfo ? [[d.category, `/category/${catInfo.slug}/`]] : []),
    [d.name, `/grant/${d.id}/`],
  ];

  const related = findRelated(d);
  const guide = guideBySeries.get(seriesKey(d));
  const grantEvents = icsEvents(d, TODAY, 'zh');
  if (grantEvents.length) writeOut(`grant/${d.id}/calendar.ics`, icsCalendar(grantEvents, { lang: 'zh', stamp: icsStamp, name: d.name, desc: `${d.org} · ${SITE_NAME}`, remind: true }));

  const guideBannerHtml = guide ? `
  <aside class="guide-banner" aria-label="申请指南">
    <div class="guide-banner-text">
      <strong>${esc(guide.banner?.heading || `${guide.title}申请指南`)}</strong>
      <span>${esc(guide.banner?.summary || guide.summary)}</span>
    </div>
    <a class="btn" href="/guides/${esc(guide.slug)}/">查看申请指南 →</a>
  </aside>` : '';

  const bodyHtml = `
<article>
  <header class="hero-card">
    <div class="badge-row">
      ${statusBadgeHtml(d)}
      <span class="badge">${esc(d.category)}</span>
      <span class="badge">${esc(scope)}</span>
      <span class="badge">${esc(disciplinesText)}</span>
    </div>
    <h1>${esc(d.name)}</h1>
    <p class="subtitle">发布机构：${esc(d.org)} · 适用领域：${esc(d.fields)} · 资料核验：${esc(d.verified)}</p>
    <p class="tldr-box">${tldr}</p>
    <div class="cta-row">
      <a class="btn" href="${esc(d.sources[0].url)}" target="_blank" rel="noopener noreferrer">查看官方通知原文 ↗</a>
      ${grantEvents.length ? `<a class="btn btn-secondary" href="/grant/${esc(d.id)}/calendar.ics">加入日历 (.ics)</a>` : ''}
      <a class="btn btn-secondary" href="/#o=${esc(d.id)}">在交互式雷达中打开</a>
      <a class="btn btn-secondary" href="/grant/${esc(d.id)}/index.md">Markdown 摘要 (.md)</a>
    </div>
  </header>${guideBannerHtml}

  <section class="section-card">
    <h2>项目核心信息</h2>
    <p>${esc(d.summary)}</p>
    <table class="facts-grid">
      <tbody>
        <tr><th>当前状态</th><td>${statusBadgeHtml(d)} ${esc(dateSummary)}</td></tr>
        <tr><th>发布与资助机构</th><td>${esc(d.org)}</td></tr>
        <tr><th>机会类型与范围</th><td>${esc(d.category)} · ${esc(scope)}</td></tr>
        <tr><th>适用学科与领域</th><td>${esc(disciplinesText)}（${esc(d.fields)}）</td></tr>
        <tr><th>面向对象</th><td>${esc(audienceText)}</td></tr>
        <tr><th>资格与限项条件</th><td>${esc(d.eligibility)}</td></tr>
        <tr><th>地域与依托单位要求</th><td>${esc(d.geographyNote || '以项目指南与依托单位要求为准。')}</td></tr>
        <tr><th>资助额度 / 参与形式</th><td>${esc(d.support)}</td></tr>
        <tr><th>日期与时间说明</th><td>${esc(d.dateLabel)}${d.timeNote ? '；' + esc(d.timeNote) : ''}</td></tr>
        <tr><th>建议准备时间</th><td>${esc(d.prep)}</td></tr>
        <tr><th>下一步行动建议</th><td>${esc(d.next)}</td></tr>
        <tr><th>核验日期与原则</th><td>${esc(d.verified)}（依据官方原文核验，不凭往年规律猜测下一轮截止日期）</td></tr>
      </tbody>
    </table>
  </section>

${renderRounds(d, records)}

  <section class="section-card">
    <h2>官方来源链接</h2>
    <ul class="source-list">
      ${d.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a><span class="cell-muted">${esc(new URL(s.url).hostname)}</span></li>`).join('')}
    </ul>
    ${d.sourceNote ? `<p class="meta-note">来源说明：${esc(d.sourceNote)}</p>` : ''}
    ${renderReportRow(d)}
  </section>

  ${renderFaqSection(faqs, '常见问题（FAQ）')}

  <section class="section-card">
    <h2>相关科研基金与项目</h2>
    <div class="related-grid">
      ${related.map(r => `<a class="mini-card" href="/grant/${esc(r.id)}/">
        <div>${statusBadgeHtml(r)}</div>
        <strong>${esc(r.name)}</strong>
        <small>${esc(r.org)} · ${esc(scopeLabel(r))}</small>
        <small>${esc(datesText(r))}</small>
      </a>`).join('')}
    </div>
  </section>
</article>`;

  const grantJsonLd = {
    '@type': 'MonetaryGrant',
    '@id': `${ORIGIN}/grant/${d.id}/#grant`,
    name: d.name,
    description: `${d.summary} 资助：${d.support} 资格：${d.eligibility}`,
    url: `${ORIGIN}/grant/${d.id}/`,
    funder: { '@type': 'Organization', name: d.org },
    areaServed: d.jurisdiction?.country || d.jurisdiction?.city || d.jurisdiction?.province || (d.region === '国内' ? '中国' : 'International'),
    sameAs: d.sources.map(s => s.url),
    dateModified: d.verified,
    license: LICENSE_URL,
  };

  const hasEn = Object.hasOwn(enDict, d.id);
  const hreflangHead = hasEn
    ? `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/grant/${d.id}/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/grant/${d.id}/">\n`
    : '';
  const html = renderShell({
    lang: 'zh-CN',
    title,
    description,
    canonicalPath: `/grant/${d.id}/`,
    currentNav: d.scope === 'overseas' ? '/overseas/' : '/national/',
    breadcrumbs,
    bodyHtml,
    jsonLdGraph: [grantJsonLd, breadcrumbJsonLd(breadcrumbs), faqJsonLd(faqs)],
    extraHead: `${hreflangHead}<link rel="alternate" type="text/markdown" href="${ORIGIN}/grant/${d.id}/index.md">`,
  });

  writeOut(`grant/${d.id}/index.html`, html);
  registerUrl(`/grant/${d.id}/`, d.verified, d.status === 'open' || d.status === 'upcoming' ? '0.9' : '0.6', d.status === 'closed' ? 'monthly' : 'weekly');

  // Matching Markdown mirror for AI agents & retrieval pipelines
  const md = `# ${d.name}

- **Canonical URL:** ${ORIGIN}/grant/${d.id}/
- **Funder / Organization:** ${d.org}
- **Status:** ${phaseLabel} (${d.status})
- **Dates:** ${dateSummary}
- **Category:** ${d.category}
- **Scope / Geography:** ${scope}
- **Disciplines:** ${disciplinesText}
- **Fields:** ${d.fields}
- **Target Audience:** ${audienceText}
- **Last Verified:** ${d.verified}

## Summary
${d.summary}

## Eligibility & Geographic Requirements
- **Eligibility:** ${d.eligibility}
- **Geography Note:** ${d.geographyNote || '以项目指南与依托单位要求为准。'}

## Funding / Support
${d.support}

## Schedule & Preparation
- **Stored Label:** ${d.dateLabel}
${d.opensOn ? `- **Opens On:** ${d.opensOn}\n` : ''}${d.deadline ? `- **Deadline:** ${d.deadline}${d.deadlineTime ? ' ' + d.deadlineTime : ''}\n` : ''}- **Time Note:** ${d.timeNote || '以官方最新通知为准。'}
- **Recommended Prep:** ${d.prep}
- **Next Step:** ${d.next}

## Official Sources
${d.sources.map(s => `- [${s.label}](${s.url})`).join('\n')}
${d.sourceNote ? `\n> Source note: ${d.sourceNote}\n` : ''}${guide ? `\n## Application Guide\n- [${guide.title}申请指南](${ORIGIN}/guides/${guide.slug}/) ([Markdown](${ORIGIN}/guides/${guide.slug}/index.md))\n` : ''}
---
Source: 科研基金雷达 (SciGrant Radar) · ${ORIGIN}/ · License: CC BY-NC 4.0
`;
  writeOut(`grant/${d.id}/index.md`, md);
}

// ---------------------------------------------------------------------------
// 1b. Build Programme Application Guide Pages (/guides/ & /guides/<slug>/)
// ---------------------------------------------------------------------------
function renderGuideTableHtml(table) {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return '';
  return `<div class="table-wrap"><table class="data-table">
    <thead><tr>${table.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${table.rows.map(row => `<tr>${row.map((cell, idx) => idx === 0 ? `<td><strong>${esc(cell)}</strong></td>` : `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function renderGuideTableMd(table) {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return '';
  const cleanCell = v => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  return [
    '| ' + table.headers.map(cleanCell).join(' | ') + ' |',
    '| ' + table.headers.map(() => '---').join(' | ') + ' |',
    ...table.rows.map(r => '| ' + r.map(cleanCell).join(' | ') + ' |'),
  ].join('\n');
}

if (guides.length) {
  const guideCardsHtml = [];
  for (const g of guides) {
    const seriesRounds = roundsBySeries.get(g.series) || [];
    const latest = seriesRounds[0] || null;
    const lastmod = [g.verified, ...seriesRounds.map(r => r.verified)].filter(Boolean).sort().at(-1) || latestRunDate;
    const scope = latest ? scopeLabel(latest) : '';
    const dateSummary = latest ? datesText(latest) : '';
    const phaseLabel = latest ? (PHASE[latest.phase] || latest.status) : '';
    const guideSources = Array.isArray(g.sources) && g.sources.length ? g.sources : (latest?.sources || []);
    const faqPairs = (g.faqs || []).map(item => [item.q, item.a]);

    const tocItems = [];
    if (Array.isArray(g.eligibilityCards) && g.eligibilityCards.length) tocItems.push(['eligibility', '基本申请条件']);
    if (g.comparison) tocItems.push([g.comparison.id || 'comparison', g.comparison.toc || g.comparison.heading]);
    for (const sec of g.sections || []) tocItems.push([sec.id, sec.toc || sec.heading]);
    if (seriesRounds.length) tocItems.push(['rounds', '历年批次记录']);
    if (faqPairs.length) tocItems.push(['faq', '常见问题']);
    if (guideSources.length) tocItems.push(['sources', '官方来源与文件']);

    const eligibilityHtml = (Array.isArray(g.eligibilityCards) && g.eligibilityCards.length) ? `
    <section class="section-card" id="eligibility">
      <h2>基本申请条件</h2>
      <div class="criteria-grid">
        ${g.eligibilityCards.map(c => `<div class="criteria-card"><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p></div>`).join('')}
      </div>
    </section>` : '';

    const comparisonHtml = g.comparison ? `
    <section class="section-card" id="${esc(g.comparison.id || 'comparison')}">
      <h2>${esc(g.comparison.heading)}</h2>
      ${g.comparison.intro ? `<p>${esc(g.comparison.intro)}</p>` : ''}
      ${renderGuideTableHtml(g.comparison)}
    </section>` : '';

    const sectionsHtml = (g.sections || []).map(sec => `
    <section class="section-card" id="${esc(sec.id)}">
      <h2>${esc(sec.heading)}</h2>
      ${(sec.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('')}
      ${renderGuideTableHtml(sec.table)}
      ${Array.isArray(sec.bullets) && sec.bullets.length ? `<ul class="guide-bullets">${sec.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
      ${sec.note ? `<p class="guide-callout">${esc(sec.note)}</p>` : ''}
    </section>`).join('');

    const roundsHtml = seriesRounds.length ? `
    <section class="section-card" id="rounds">
      <h2>历年批次记录</h2>
      <p class="meta-note">以下为已核实的历年官方时间，仅供参考；下一年度具体时间以官方通知为准。</p>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>轮次</th><th>开放</th><th>截止</th><th>状态</th><th>核验日期</th></tr></thead>
        <tbody>${seriesRounds.map(r => `<tr>
          <td><a class="grant-link" href="/grant/${esc(r.id)}/">${esc(r.name)}</a></td>
          <td>${r.opening ? `<time datetime="${r.opening}">${r.opening}</time>` : '<span class="cell-muted">未公布</span>'}</td>
          <td>${r.closing ? `<time datetime="${r.closing}">${r.closing}</time>` : '<span class="cell-muted">未公布</span>'}</td>
          <td>${statusBadgeHtml(r)}</td>
          <td>${esc(r.verified)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>` : '';

    const sourcesHtml = guideSources.length ? `
    <section class="section-card" id="sources">
      <h2>官方来源与文件</h2>
      <ul class="source-list">
        ${guideSources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a><span class="cell-muted">${esc(new URL(s.url).hostname)}</span></li>`).join('')}
      </ul>
      ${latest ? renderReportRow(latest) : ''}
    </section>` : '';

    const latestBoxHtml = latest ? `
    <div class="latest-round-box">
      <p class="latest-round-head">最新公布轮次</p>
      <dl class="latest-round-grid">
        <div><dt>轮次</dt><dd><a href="/grant/${esc(latest.id)}/">${esc(latest.name)}</a></dd></div>
        <div><dt>申报时间</dt><dd>${esc(dateSummary)}</dd></div>
        <div><dt>当前状态</dt><dd>${statusBadgeHtml(latest)}</dd></div>
      </dl>
    </div>` : '';

    const breadcrumbs = [
      ['首页', '/'],
      ['项目指南', '/guides/'],
      [g.title, `/guides/${g.slug}/`],
    ];

    const bodyHtml = `
<article>
  <header class="hero-card">
    <div class="badge-row">
      <span class="badge">申请指南</span>
      ${latest ? `<span class="badge">${esc(latest.category)}</span><span class="badge">${esc(scope)}</span>${statusBadgeHtml(latest)}` : ''}
    </div>
    <h1>${esc(g.seoTitle || g.title)}</h1>
    <p class="subtitle">${latest ? `发布机构：${esc(latest.org)} · ` : ''}规则依据：${esc(g.ruleBasis)} · 核验日期：${esc(lastmod)}</p>
    <p class="tldr-box">${esc(g.tldr)}</p>
    ${latestBoxHtml}
    <div class="cta-row">
      ${g.applicationUrl ? `<a class="btn" href="${esc(g.applicationUrl)}" target="_blank" rel="noopener noreferrer">${esc(g.applicationLabel || '官方申报入口')} ↗</a>` : ''}
      ${latest ? `<a class="btn btn-secondary" href="/grant/${esc(latest.id)}/">查看 ${esc(latest.name)} 详情</a>` : ''}
      ${latest ? `<a class="btn btn-secondary" href="/#o=${esc(latest.id)}">在交互式雷达中打开</a>` : ''}
      <a class="btn btn-secondary" href="/guides/${esc(g.slug)}/index.md">Markdown 摘要 (.md)</a>
    </div>
  </header>

  <div class="guide-layout">
    <div class="guide-main">
      ${eligibilityHtml}
      ${comparisonHtml}
      ${sectionsHtml}
      ${roundsHtml}
      ${faqPairs.length ? `<div id="faq">${renderFaqSection(faqPairs, '常见问题（FAQ）')}</div>` : ''}
      ${sourcesHtml}
    </div>
    ${tocItems.length ? `<aside class="guide-toc" aria-label="本页目录">
      <p class="guide-toc-title">本页目录</p>
      <ul class="toc-list">
        ${tocItems.map(([id, label]) => `<li><a href="#${esc(id)}">${esc(label)}</a></li>`).join('')}
      </ul>
    </aside>` : ''}
  </div>
</article>`;

    const articleLd = {
      '@type': 'Article',
      headline: g.seoTitle || g.title,
      description: g.metaDescription || g.summary,
      url: `${ORIGIN}/guides/${g.slug}/`,
      inLanguage: 'zh-CN',
      dateModified: lastmod,
      author: { '@type': 'Organization', name: `${SITE_NAME} · ${SITE_NAME_EN}`, url: `${ORIGIN}/` },
      publisher: { '@type': 'Organization', name: `${SITE_NAME} · ${SITE_NAME_EN}`, url: `${ORIGIN}/` },
      ...(latest ? { about: { '@type': 'MonetaryGrant', '@id': `${ORIGIN}/grant/${latest.id}/#grant`, name: latest.name } } : {}),
      license: LICENSE_URL,
    };

    const html = renderShell({
      lang: 'zh-CN',
      title: `${g.seoTitle || g.title} | ${SITE_NAME}`,
      description: clip(g.metaDescription || g.summary, 160),
      canonicalPath: `/guides/${g.slug}/`,
      currentNav: latest?.scope === 'overseas' ? '/overseas/' : '/national/',
      breadcrumbs,
      bodyHtml,
      jsonLdGraph: [articleLd, breadcrumbJsonLd(breadcrumbs), ...(faqPairs.length ? [faqJsonLd(faqPairs)] : [])],
      extraHead: `<link rel="alternate" type="text/markdown" href="${ORIGIN}/guides/${g.slug}/index.md">`,
    });

    writeOut(`guides/${g.slug}/index.html`, html);
    registerUrl(`/guides/${g.slug}/`, lastmod, '0.8', 'monthly');

    const guideMd = `# ${g.seoTitle || g.title}

- **Canonical URL:** ${ORIGIN}/guides/${g.slug}/
${latest ? `- **Funder / Organization:** ${latest.org}\n- **Latest Round:** [${latest.name}](${ORIGIN}/grant/${latest.id}/) (${dateSummary.startsWith(phaseLabel) ? dateSummary : `${phaseLabel} · ${dateSummary}`})\n` : ''}- **Rule Basis:** ${g.ruleBasis}
- **Last Verified:** ${lastmod}
${g.applicationUrl ? `- **Application Portal:** ${g.applicationUrl}\n` : ''}
## Overview
${g.tldr}
${Array.isArray(g.eligibilityCards) && g.eligibilityCards.length ? `\n## 基本申请条件\n${g.eligibilityCards.map(c => `- **${c.title}：** ${c.body}`).join('\n')}\n` : ''}${g.comparison ? `\n## ${g.comparison.heading}\n${g.comparison.intro ? g.comparison.intro + '\n\n' : ''}${renderGuideTableMd(g.comparison)}\n` : ''}${(g.sections || []).map(sec => `\n## ${sec.heading}\n${(sec.paragraphs || []).join('\n\n')}${sec.table ? '\n\n' + renderGuideTableMd(sec.table) : ''}${Array.isArray(sec.bullets) && sec.bullets.length ? '\n\n' + sec.bullets.map(b => `- ${b}`).join('\n') : ''}${sec.note ? '\n\n> ' + sec.note : ''}\n`).join('')}${seriesRounds.length ? `\n## 历年批次记录\n${seriesRounds.map(r => `- [${r.name}](${ORIGIN}/grant/${r.id}/) — ${datesText(r)}（核验：${r.verified}）`).join('\n')}\n` : ''}${faqPairs.length ? `\n## 常见问题（FAQ）\n${faqPairs.map(([q, a]) => `### ${q}\n${a}`).join('\n\n')}\n` : ''}
## 官方来源与文件
${guideSources.map(s => `- [${s.label}](${s.url})`).join('\n')}

---
Source: 科研基金雷达 (SciGrant Radar) · ${ORIGIN}/ · License: CC BY-NC 4.0
`;
    writeOut(`guides/${g.slug}/index.md`, guideMd);

    guideCardsHtml.push(`<a class="mini-card" href="/guides/${esc(g.slug)}/">
      <div><span class="badge">申请指南</span>${latest ? ` ${statusBadgeHtml(latest)}` : ''}</div>
      <strong>${esc(g.title)}</strong>
      <small>${esc(g.banner?.summary || g.summary)}</small>
      <small>${latest ? `${esc(latest.org)} · ` : ''}核验：${esc(lastmod)}</small>
    </a>`);
  }

  const guidesLastmod = guides.map(g => g.verified).filter(Boolean).sort().at(-1) || latestRunDate;
  const guidesIndexBreadcrumbs = [['首页', '/'], ['项目指南', '/guides/']];
  const guidesIndexBody = `
<section class="hero-card">
  <h1>项目申请指南</h1>
  <p class="tldr-box">整理重点科研基金与奖学金的官方申请条件、资助类别、材料清单与常见疑问，均依据资助机构官方指南原文核对。</p>
  <div class="cta-row">
    <a class="btn" href="/">返回交互式雷达</a>
    <a class="btn btn-secondary" href="/open/">查看当前开放项目</a>
  </div>
</section>
<section class="section-card">
  <h2>已发布指南（${guides.length}）</h2>
  <div class="related-grid">${guideCardsHtml.join('')}</div>
</section>`;

  const guidesIndexLd = {
    '@type': 'CollectionPage',
    name: '项目申请指南',
    description: '重点科研基金与奖学金的官方申请条件、材料清单、评选流程与常见疑问汇总。',
    url: `${ORIGIN}/guides/`,
    inLanguage: 'zh-CN',
    dateModified: guidesLastmod,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: guides.length,
      itemListElement: guides.map((g, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: g.title,
        url: `${ORIGIN}/guides/${g.slug}/`,
      })),
    },
  };

  writeOut('guides/index.html', renderShell({
    lang: 'zh-CN',
    title: `项目申请指南 | ${SITE_NAME}`,
    description: '重点科研基金与奖学金的官方申请条件、资助类别、材料清单与常见疑问汇总。',
    canonicalPath: '/guides/',
    currentNav: '/national/',
    breadcrumbs: guidesIndexBreadcrumbs,
    bodyHtml: guidesIndexBody,
    jsonLdGraph: [guidesIndexLd, breadcrumbJsonLd(guidesIndexBreadcrumbs)],
  }));
  registerUrl('/guides/', guidesLastmod, '0.8', 'monthly');
}

// ---------------------------------------------------------------------------
// 2. Build Hub Pages (Scope, Category, Region, Country, Audience)
// ---------------------------------------------------------------------------
const hubLinks = { scopes: [], categories: [], regions: [], countries: [], audiences: [], deadlines: [] };

function buildHubPage({
  urlPath,
  title,
  h1,
  description,
  intro,
  items,
  breadcrumbs,
  currentNav = '',
  faqs = [],
  relatedPills = [],
  priority = '0.8',
  isEnglish = false,
  altLangPath = '',
}) {
  const lastmod = maxDate(items);
  const openCount = items.filter(d => d.status === 'open').length;
  const upcomingCount = items.filter(d => d.status === 'upcoming').length;

  const defaultFaqs = faqs.length ? faqs : isEnglish ? [
    [
      `How many opportunities under "${h1}" are currently open or upcoming?`,
      `This hub tracks ${items.length} verified programmes, including ${openCount} currently open and ${upcomingCount} upcoming (latest check: ${lastmod}). Closed rounds are retained for next-cycle planning.`,
    ],
    [
      'How are grant deadlines and eligibility verified?',
      'Every entry links directly to official funder notices and records a manual verification date. Deadlines are never guessed or rolled forward from previous annual rounds.',
    ],
  ] : [
    [
      `${h1}目前有多少项正在开放或待开放？`,
      `当前共收录 ${items.length} 项相关机会，其中开放中 ${openCount} 项、待开放 ${upcomingCount} 项（最近核验日期：${lastmod}）。历年已截止项目同样保留，便于提前规划下一年度申报节奏。`,
    ],
    [
      `这些项目信息的日期和资格可靠吗？`,
      `每条记录均附官方通知原始链接与人工核验日期。本站不沿用往年日期推测新一轮截止时间，未获官方确认的新批次均标注为“待核实”或保留上轮记录供参考。`,
    ],
  ];

  const hubGuides = isEnglish ? [] : (guidesByHub.get(urlPath) || []);
  const hubGuidesHtml = hubGuides.length ? `
<section class="section-card">
  <h2>相关申请指南</h2>
  <div class="related-grid">
    ${hubGuides.map(g => `<a class="mini-card" href="/guides/${esc(g.slug)}/">
      <div><span class="badge">申请指南</span></div>
      <strong>${esc(g.title)}</strong>
      <small>${esc(g.banner?.summary || g.summary)}</small>
    </a>`).join('')}
  </div>
</section>` : '';

  const bodyHtml = `
<section class="hero-card">
  <h1>${esc(h1)}</h1>
  <p class="tldr-box">${esc(intro)}</p>
  ${renderStatsStrip(items, { en: isEnglish })}
  <div class="cta-row">
    <a class="btn" href="${isEnglish ? '/en/' : '/'}">${isEnglish ? 'Open Interactive Filter Radar' : '在交互式时间线中筛选'}</a>
    <a class="btn btn-secondary" href="${isEnglish ? '/en/calendar.ics' : '/calendar.ics'}">${isEnglish ? 'Subscribe Calendar (.ics)' : '订阅截止日历 (.ics)'}</a>
    <a class="btn btn-secondary" href="${isEnglish ? '/en/feed.xml' : '/feed.xml'}">${isEnglish ? 'Atom Feed' : 'Atom 订阅'}</a>
  </div>
</section>
${hubGuidesHtml}
<section class="section-card">
  <h2>${isEnglish ? `Opportunities (${items.length})` : `项目清单（共 ${items.length} 项）`}</h2>
  ${renderComparisonTable(items, { en: isEnglish })}
</section>

${relatedPills.length ? `<section class="section-card">
  <h2>${isEnglish ? 'Explore Related Hubs' : '按其他维度继续浏览'}</h2>
  <div class="pill-links">${relatedPills.map(([label, href, count]) => `<a href="${esc(href)}">${esc(label)}${count != null ? ` <span>${count}</span>` : ''}</a>`).join('')}</div>
</section>` : ''}

${renderFaqSection(defaultFaqs, isEnglish ? 'Frequently Asked Questions' : '常见问题')}
`;

  const collectionLd = {
    '@type': 'CollectionPage',
    name: h1,
    description,
    url: `${ORIGIN}${urlPath}`,
    inLanguage: isEnglish ? 'en' : 'zh-CN',
    dateModified: lastmod,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.slice(0, 50).map((d, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: d.name,
        url: `${ORIGIN}${isEnglish ? '/en/grant/' : '/grant/'}${d.id}/`,
      })),
    },
  };

  const extraHead = altLangPath
    ? `<link rel="alternate" hreflang="${isEnglish ? 'en' : 'zh-CN'}" href="${ORIGIN}${urlPath}">\n<link rel="alternate" hreflang="${isEnglish ? 'zh-CN' : 'en'}" href="${ORIGIN}${altLangPath}">`
    : '';

  const html = renderShell({
    lang: isEnglish ? 'en' : 'zh-CN',
    title,
    description,
    canonicalPath: urlPath,
    currentNav,
    breadcrumbs,
    bodyHtml,
    jsonLdGraph: [collectionLd, breadcrumbJsonLd(breadcrumbs), faqJsonLd(defaultFaqs)],
    extraHead,
    isEnglish,
  });

  writeOut(path.join(urlPath.replace(/^\//, ''), 'index.html'), html);
  registerUrl(urlPath, lastmod, priority, 'weekly');
}

// 2a. Core Scope & Status Hubs
const openAndUpcoming = records.filter(d => d.status === 'open' || d.status === 'upcoming');
const nationalRecords = records.filter(d => d.scope === 'national');
const hmtRecords = records.filter(d => d.scope === 'hmt');
const overseasRecords = records.filter(d => d.scope === 'overseas');

const scopePills = [
  ['开放中与待开放', '/open/', openAndUpcoming.length],
  ['全国性项目', '/national/', nationalRecords.length],
  ['境外机会', '/overseas/', overseasRecords.length],
  ['港澳台项目', '/hmt/', hmtRecords.length],
  ['月度截止日历', '/deadlines/', null],
];

buildHubPage({
  urlPath: '/open/',
  title: `正在开放与即将开放的科研基金项目（${openAndUpcoming.length}项） | ${SITE_NAME}`,
  h1: '正在开放与即将开放的科研基金与人才项目',
  description: `汇总当前开放中（${records.filter(d => d.status === 'open').length}项）与待开放（${records.filter(d => d.status === 'upcoming').length}项）的国内外科研基金、青年人才、博士后与国际交流项目，附官方来源与精确截止日期。`,
  intro: `本页实时汇总科研基金雷达中当前处于“开放中”与“待开放”状态的 ${openAndUpcoming.length} 项科研基金、青年人才、博士后及国际合作机会，按紧迫程度与截止日期排序，每条均附官方通知核验链接。`,
  items: openAndUpcoming,
  breadcrumbs: [['首页', '/'], ['开放中与待开放', '/open/']],
  currentNav: '/open/',
  relatedPills: scopePills,
  priority: '0.95',
  altLangPath: '/en/open/',
});
hubLinks.scopes.push(['开放中与待开放', '/open/', openAndUpcoming.length]);

buildHubPage({
  urlPath: '/national/',
  title: `全国性科研基金与国家级人才项目汇总（${nationalRecords.length}项） | ${SITE_NAME}`,
  h1: '全国性科研基金、青年人才与博士后项目汇总',
  description: `收录国家自然科学基金（NSFC）、国家社科基金、中国博士后科学基金、国家留学基金（CSC）、科技部重点研发及教育部社科等 ${nationalRecords.length} 项全国性科研资助项目。`,
  intro: `汇总国家自然科学基金委员会（NSFC）、全国哲学社会科学工作办公室、中国博士后科学基金会、国家留学基金委（CSC）、科技部与教育部等发布的 ${nationalRecords.length} 项全国性科研资助与人才项目。`,
  items: nationalRecords,
  breadcrumbs: [['首页', '/'], ['全国性项目', '/national/']],
  currentNav: '/national/',
  relatedPills: scopePills,
  priority: '0.9',
});
hubLinks.scopes.push(['全国性项目', '/national/', nationalRecords.length]);

buildHubPage({
  urlPath: '/overseas/',
  title: `境外科研基金与海外博士后奖学金汇总（${overseasRecords.length}项） | ${SITE_NAME} ${SITE_NAME_EN}`,
  h1: '境外科研基金、海外博士后与国际资助项目汇总',
  description: `覆盖英国、德国、欧盟、新加坡、日本等地区的 ${overseasRecords.length} 项国际科研基金与博士后项目（MSCA、EMBO、HFSP、JSPS、洪堡、DAAD、牛顿基金、NRF 等），注明国籍与依托单位限制。`,
  intro: `面向在海外或拟赴境外开展研究的学者与博士后，收录覆盖英国、德国、欧洲各国、新加坡、日本及多国计划的 ${overseasRecords.length} 项境外科研基金、博士后与访问项目，清晰标注资助金额、截止时间与国籍/单位限制。`,
  items: overseasRecords,
  breadcrumbs: [['首页', '/'], ['境外机会', '/overseas/']],
  currentNav: '/overseas/',
  relatedPills: COUNTRY_HUBS.map(c => [c.name, `/country/${c.slug}/`, overseasRecords.filter(d => countryTab(d) === c.key).length]),
  priority: '0.9',
});
hubLinks.scopes.push(['境外机会', '/overseas/', overseasRecords.length]);

buildHubPage({
  urlPath: '/hmt/',
  title: `港澳台科研基金与博士后人才项目汇总（${hmtRecords.length}项） | ${SITE_NAME}`,
  h1: '香港、澳门与台湾地区科研基金及人才项目',
  description: `汇总香港、澳门、台湾地区高校及资助机构发布的 ${hmtRecords.length} 项科研基金、博士后与学术交流项目，含官方指南与核验日期。`,
  intro: `汇总面向香港、澳门及台湾地区依托高校或科研机构的 ${hmtRecords.length} 项科研资助与博士后项目，每条均标注官方申请入口与资格条件。`,
  items: hmtRecords,
  breadcrumbs: [['首页', '/'], ['港澳台项目', '/hmt/']],
  currentNav: '/national/',
  relatedPills: scopePills,
  priority: '0.75',
});
hubLinks.scopes.push(['港澳台项目', '/hmt/', hmtRecords.length]);

// 2b. Category Hubs
const allCategoryPills = Object.entries(CATEGORY_SLUGS).map(([cat, info]) => [
  cat, `/category/${info.slug}/`, records.filter(d => d.category === cat).length,
]);
for (const [cat, info] of Object.entries(CATEGORY_SLUGS)) {
  const items = records.filter(d => d.category === cat);
  if (!items.length) continue;
  buildHubPage({
    urlPath: `/category/${info.slug}/`,
    title: `${cat}项目申报汇总与时间表（${items.length}项） | ${SITE_NAME}`,
    h1: `${cat}项目汇总与申报时间表`,
    description: `${info.desc} 共收录 ${items.length} 项，附官方通知与核验日期。`,
    intro: `${info.desc} 当前共收录 ${items.length} 项，支持查看每项的申请条件、资助额度、开放/截止时间与官方指南链接。`,
    items,
    breadcrumbs: [['首页', '/'], [cat, `/category/${info.slug}/`]],
    relatedPills: allCategoryPills,
    priority: '0.85',
    altLangPath: enRecords.some(d => d.category === cat) ? `/en/category/${info.slug}/` : '',
  });
  hubLinks.categories.push([cat, `/category/${info.slug}/`, items.length]);
}

// 2c. Regional Hubs (Provinces & Qualifying Cities)
const provinceEntries = Object.keys(AREAS)
  .map(prov => {
    const items = records.filter(d =>
      d.jurisdiction?.province === prov
      || (d.eligibleAreas || []).some(a => a.province === prov)
    );
    return { prov, slug: PROVINCE_SLUGS[prov], items };
  })
  .filter(e => e.slug && e.items.length >= 2);

const provincePills = provinceEntries.map(e => [`${e.prov}科研项目`, `/region/${e.slug}/`, e.items.length]);

for (const { prov, slug, items } of provinceEntries) {
  const isMunicipality = ['北京', '上海', '重庆', '天津'].includes(prov);
  const AUTONOMOUS = { '广西': '广西壮族自治区', '内蒙古': '内蒙古自治区', '宁夏': '宁夏回族自治区', '新疆': '新疆维吾尔自治区', '西藏': '西藏自治区' };
  const label = isMunicipality ? `${prov}市` : AUTONOMOUS[prov] || `${prov}省`;
  buildHubPage({
    urlPath: `/region/${slug}/`,
    title: `${label}科研基金、人才计划与博士后项目汇总（${items.length}项） | ${SITE_NAME}`,
    h1: `${label}科研基金与人才项目申报汇总`,
    description: `汇总${label}科技厅/科委、社科规划办、人社部门及地方高校相关的 ${items.length} 项省级、市级与跨区域联合科研资助项目，附官方指南与截止日期。`,
    intro: `汇总覆盖${label}依托单位的 ${items.length} 项省级、市级及跨地区联合科研基金、青年人才与博士后项目。申请前请同时核对全国性项目与所在单位内部截止时间。`,
    items,
    breadcrumbs: [['首页', '/'], [`${prov}科研项目`, `/region/${slug}/`]],
    relatedPills: provincePills,
    priority: '0.8',
  });
  hubLinks.regions.push([prov, `/region/${slug}/`, items.length]);
}

// Qualifying city hubs (>= 3 city-specific opportunities)
const cityGroups = new Map();
for (const d of records) {
  const city = d.jurisdiction?.city;
  if (!city || !CITY_SLUGS[city]) continue;
  if (!cityGroups.has(city)) cityGroups.set(city, []);
  cityGroups.get(city).push(d);
}
for (const [city, cityOnly] of cityGroups.entries()) {
  if (cityOnly.length < 3) continue;
  const prov = cityOnly[0].jurisdiction?.province;
  const items = records.filter(d =>
    d.jurisdiction?.city === city
    || (d.eligibleAreas || []).some(a => a.province === prov && (!a.city || a.city === city))
  );
  const slug = CITY_SLUGS[city];
  buildHubPage({
    urlPath: `/region/${slug}/`,
    title: `${city}市科研基金与人才资助项目汇总（${items.length}项） | ${SITE_NAME}`,
    h1: `${city}市及覆盖该地区的科研基金与人才项目`,
    description: `包含 ${city}市级专项（${cityOnly.length}项）及覆盖${city}的${prov}省级、联合科研资助共 ${items.length} 项，附官方通知与申请资格。`,
    intro: `汇总面向${city}市依托单位的市级专项（${cityOnly.length}项）以及覆盖${city}的${prov}省级与跨地区联合项目，共 ${items.length} 项。`,
    items,
    breadcrumbs: [['首页', '/'], ...(prov && PROVINCE_SLUGS[prov] ? [[`${prov}科研项目`, `/region/${PROVINCE_SLUGS[prov]}/`]] : []), [`${city}市`, `/region/${slug}/`]],
    relatedPills: provincePills,
    priority: '0.75',
  });
  hubLinks.regions.push([`${city}市`, `/region/${slug}/`, items.length]);
}

// 2d. Destination Country Hubs
const countryPills = COUNTRY_HUBS.map(c => [
  c.key === '其他' ? '多国及其他' : c.key,
  `/country/${c.slug}/`,
  overseasRecords.filter(d => countryTab(d) === c.key).length,
]);
for (const hub of COUNTRY_HUBS) {
  const items = overseasRecords.filter(d => countryTab(d) === hub.key);
  if (!items.length) continue;
  buildHubPage({
    urlPath: `/country/${hub.slug}/`,
    title: `${hub.name}（${items.length}项） | ${hub.en} | ${SITE_NAME}`,
    h1: hub.name,
    description: `${hub.desc} 共收录 ${items.length} 项，含资助金额、申请资格与官网链接。`,
    intro: `${hub.desc} 当前收录 ${items.length} 项，保留官方英文项目名称与官网入口，便于直接检索与对比。`,
    items,
    breadcrumbs: [['首页', '/'], ['境外机会', '/overseas/'], [hub.key, `/country/${hub.slug}/`]],
    currentNav: '/overseas/',
    relatedPills: countryPills,
    priority: '0.85',
    altLangPath: hub.slug === 'other' ? '/en/country/apac-global/' : hub.slug === 'us' ? '/en/country/north-america/' : hub.slug === 'japan' ? '' : `/en/country/${hub.slug}/`,
  });
  hubLinks.countries.push([hub.key === '其他' ? '多国及其他' : hub.key, `/country/${hub.slug}/`, items.length]);
}

// 2e. Audience Hubs
const audiencePills = AUDIENCE_HUBS.map(a => [
  a.name,
  `/audience/${a.slug}/`,
  records.filter(d => d.audience.some(x => a.match.includes(x))).length,
]);
for (const aud of AUDIENCE_HUBS) {
  const items = records.filter(d => d.audience.some(x => aud.match.includes(x)));
  if (!items.length) continue;
  buildHubPage({
    urlPath: `/audience/${aud.slug}/`,
    title: `${aud.name}可申请的科研基金与资助项目（${items.length}项） | ${SITE_NAME}`,
    h1: `面向${aud.name}的科研基金与资助机会`,
    description: `${aud.desc} 共收录 ${items.length} 项国内外项目，附申请条件、资助额度与截止时间。`,
    intro: `${aud.desc} 本页汇集适用人群包含“${aud.match.join('”或“')}”的 ${items.length} 项国内外项目。`,
    items,
    breadcrumbs: [['首页', '/'], [aud.name, `/audience/${aud.slug}/`]],
    relatedPills: audiencePills,
    priority: '0.8',
    altLangPath: enRecords.some(d => d.audience.some(x => aud.match.includes(x))) ? `/en/audience/${aud.slug}/` : '',
  });
  hubLinks.audiences.push([aud.name, `/audience/${aud.slug}/`, items.length]);
}

// ---------------------------------------------------------------------------
// 3. On-Site Monthly Deadline Roundups (/deadlines/ & /deadlines/YYYY-MM/)
// ---------------------------------------------------------------------------
const monthBuckets = new Map();
for (const d of records) {
  const dt = d.closing || d.opening;
  if (!dt) continue;
  const ym = dt.slice(0, 7);
  if (!monthBuckets.has(ym)) monthBuckets.set(ym, []);
  monthBuckets.get(ym).push(d);
}

const activeMonthKeys = [...monthBuckets.keys()]
  .filter(ym => {
    const list = monthBuckets.get(ym);
    const hasLive = list.some(d => d.status === 'open' || d.status === 'upcoming');
    return hasLive || (ym >= '2026-10' && list.length >= 2);
  })
  .sort();

// The English edition has its own, smaller set of monthly pages; computed here so each Chinese
// monthly page can point at its English counterpart where one exists.
const enMonthBuckets = new Map();
for (const d of enRecords) {
  const dt = d.closing || d.opening;
  if (!dt) continue;
  const ym = dt.slice(0, 7);
  if (!enMonthBuckets.has(ym)) enMonthBuckets.set(ym, []);
  enMonthBuckets.get(ym).push(d);
}
const enActiveMonths = [...enMonthBuckets.keys()]
  .filter(ym => {
    const list = enMonthBuckets.get(ym);
    return list.some(d => d.status === 'open' || d.status === 'upcoming') || (ym >= '2026-10' && list.length >= 2);
  })
  .sort();

const monthPills = activeMonthKeys.map(ym => {
  const [y, m] = ym.split('-');
  return [`${y}年${Number(m)}月`, `/deadlines/${ym}/`, monthBuckets.get(ym).length];
});

for (const ym of activeMonthKeys) {
  const [y, m] = ym.split('-');
  const mLabel = `${y}年${Number(m)}月`;
  const items = monthBuckets.get(ym).sort((a, b) => (a.closing || a.opening || '').localeCompare(b.closing || b.opening || ''));
  buildHubPage({
    urlPath: `/deadlines/${ym}/`,
    title: `${mLabel}截止与开放的科研基金项目清单（${items.length}项） | ${SITE_NAME}`,
    h1: `${mLabel}科研基金与人才项目申报日历`,
    description: `盘点 ${mLabel} 开放或截止的 ${items.length} 个国内外科研基金、青年人才、博士后与国际交流项目：谁能申、资助多少、何时截止。`,
    intro: `汇总 ${mLabel} 有明确官方开放或截止日期的 ${items.length} 项科研资助与人才机会。每条均核对官方通知原文，提醒注意所在单位的内部提前截止时间。`,
    items,
    breadcrumbs: [['首页', '/'], ['月度截止日历', '/deadlines/'], [mLabel, `/deadlines/${ym}/`]],
    currentNav: '/deadlines/',
    relatedPills: monthPills,
    altLangPath: enActiveMonths.includes(ym) ? `/en/deadlines/${ym}/` : '',
    priority: ym >= TODAY.slice(0, 7) ? '0.9' : '0.7',
  });
  hubLinks.deadlines.push([mLabel, `/deadlines/${ym}/`, items.length]);
}

// Master /deadlines/ page
const upcomingDeadlines = records
  .filter(d => (d.closing && d.closing >= TODAY) || (d.opening && d.opening >= TODAY))
  .sort((a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999'));

const deadlinesBody = `
<section class="hero-card">
  <h1>科研基金与人才项目月度申报日历</h1>
  <p class="tldr-box">按月份浏览当前及未来数月有明确官方开放或截止日期的科研基金、青年人才、博士后与国际交流项目。目前共有 <strong>${upcomingDeadlines.length}</strong> 项带有明确未来日期节点，可通过 <a href="/calendar.ics">iCalendar (.ics)</a> 订阅到日历应用。</p>
  <div class="pill-links">${monthPills.map(([label, href, count]) => `<a href="${esc(href)}">${esc(label)} <span>${count} 项</span></a>`).join('')}</div>
</section>
<section class="section-card">
  <h2>即将到来的确认日期节点（${upcomingDeadlines.length} 项）</h2>
  ${renderComparisonTable(upcomingDeadlines)}
</section>`;

writeOut('deadlines/index.html', renderShell({
  lang: 'zh-CN',
  title: `科研基金申报月度日历与截止时间汇总 | ${SITE_NAME}`,
  description: `按月份查看 2026–2027 年国内外科研基金、青年人才与博士后项目的官方开放和截止日期，支持 iCalendar (.ics) 订阅。`,
  canonicalPath: '/deadlines/',
  currentNav: '/deadlines/',
  breadcrumbs: [['首页', '/'], ['月度截止日历', '/deadlines/']],
  bodyHtml: deadlinesBody,
  jsonLdGraph: [
    {
      '@type': 'CollectionPage',
      name: '科研基金申报月度日历',
      url: `${ORIGIN}/deadlines/`,
      dateModified: latestRunDate,
    },
    breadcrumbJsonLd([['首页', '/'], ['月度截止日历', '/deadlines/']]),
  ],
  extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/deadlines/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/deadlines/">`,
}));
registerUrl('/deadlines/', latestRunDate, '0.9', 'weekly');

// ---------------------------------------------------------------------------
// 4. Authority & Provenance Pages (/sources/ and /about/)
// ---------------------------------------------------------------------------
function classifySource(s) {
  const host = (() => { try { return new URL(s.url).hostname.toLowerCase(); } catch { return ''; } })();
  const label = s.label || '';
  if (!host.endsWith('.cn') && !host.includes('sh-italent') && !host.includes('sinoss') && !label.includes('中国') && !label.includes('省') && !label.includes('市') && !label.includes('大学') && !label.includes('学院') && !label.includes('国家')) {
    return '境外资助机构与国际平台';
  }
  if (/nsfc\.gov|nopss\.gov|chinapostdoctor|csc\.edu|most\.gov|moe\.gov|cas\.cn|csiam|sinoss|cast\.org/.test(host) || label.startsWith('国家') || label.startsWith('全国') || label.startsWith('教育部') || label.startsWith('中国博士后')) {
    return '全国性与部委官方来源';
  }
  if (host.includes('.edu.cn') || /大学|学院|研究院|研究所/.test(label)) {
    return '高校与科研院所通知入口';
  }
  if (host.endsWith('.gov.cn') || /省|市|厅|局|社科/.test(label)) {
    return '省市科技、社科与人社主管部门';
  }
  return '境外资助机构与国际平台';
}

const sourceGroupOrder = [
  '全国性与部委官方来源',
  '省市科技、社科与人社主管部门',
  '高校与科研院所通知入口',
  '境外资助机构与国际平台',
];
const groupedSources = Object.fromEntries(sourceGroupOrder.map(k => [k, []]));
for (const s of sourcesList) groupedSources[classifySource(s)].push(s);

const sourcesBody = `
<section class="hero-card">
  <h1>官方来源目录（共 ${sourcesList.length} 个核验入口）</h1>
  <p class="tldr-box">科研基金雷达每周系统核查以下 <strong>${sourcesList.length}</strong> 个官方资助门户、省市科技/社科/人社主管部门、高校科研院通知栏及国际资助机构网站。每条收录机会均直接链接至原始官方公告。</p>
  <dl class="stats-strip">
    ${sourceGroupOrder.map(g => `<div class="stat-box"><dt>${esc(g)}</dt><dd>${groupedSources[g].length}</dd></div>`).join('')}
  </dl>
</section>
${sourceGroupOrder.map(g => `<section class="section-card">
  <h2>${esc(g)}（${groupedSources[g].length}）</h2>
  <ul class="source-list">
    ${groupedSources[g].map(s => {
      const host = (() => { try { return new URL(s.url).hostname; } catch { return ''; } })();
      return `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a><span class="cell-muted">${esc(host)}</span></li>`;
    }).join('')}
  </ul>
</section>`).join('')}`;

writeOut('sources/index.html', renderShell({
  lang: 'zh-CN',
  title: `官方来源目录（${sourcesList.length}个资助机构与通知入口） | ${SITE_NAME}`,
  description: `完整列出科研基金雷达每周核查的 ${sourcesList.length} 个国家级部委、省市科技厅局、高校科研院及国际科研资助机构官方入口。`,
  canonicalPath: '/sources/',
  currentNav: '/sources/',
  breadcrumbs: [['首页', '/'], ['官方来源目录', '/sources/']],
  bodyHtml: sourcesBody,
  jsonLdGraph: [
    {
      '@type': 'CollectionPage',
      name: '科研基金雷达官方来源目录',
      description: `收录 ${sourcesList.length} 个官方科研资助发布渠道`,
      url: `${ORIGIN}/sources/`,
      dateModified: latestRunDate,
    },
    breadcrumbJsonLd([['首页', '/'], ['官方来源目录', '/sources/']]),
  ],
  extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/sources/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/sources/">`,
}));
registerUrl('/sources/', latestRunDate, '0.8', 'weekly');

// /about/ page (Methodology, E-E-A-T, Update Log, License)
const RUN_TYPE_ZH = { initialize: '初始收录', correction: '人工更正', routine: '例行核查', additions: '新增收录' };
const runChanges = s => [s.added ? `新增 ${s.added} 条` : '', s.updated ? `修改 ${s.updated} 条` : '', s.type === 'routine' ? `核查 ${s.sourcesChecked}/${s.sourcesTried} 个来源` : ''].filter(Boolean).join(' · ') || '—';
const aboutBody = `
<section class="hero-card">
  <h1>关于科研基金雷达 · 核验方法与开放数据说明</h1>
  <p class="tldr-box"><strong>科研基金雷达（SciGrant Radar）</strong>是一个免费、公开、无需登录的科研资助与人才项目目录，目前收录 <strong>${records.length}</strong> 项国内外机会，持续跟踪 <strong>${sourcesList.length}</strong> 个官方发布渠道。网站开源、每周更新，所有数据经自动校验与站长人工审阅后上线。</p>
  <div class="cta-row">
    <a class="btn" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub 仓库 ↗</a>
    <a class="btn btn-secondary" href="${AUTHOR_URL}" target="_blank" rel="noopener noreferrer">作者学术主页 ↗</a>
    <a class="btn btn-secondary" href="/data/opportunities.json">原始 JSON 数据</a>
    <a class="btn btn-secondary" href="/llms.txt">AI 索引 (llms.txt)</a>
  </div>
</section>

<section class="section-card">
  <h2>数据核验原则（为什么不猜测截止日期）</h2>
  <ul>
    <li><strong>官方原文优先：</strong>每条记录必须附至少一个官方公告或权威机构转发链接，并记录精确核验日期（<code>verified</code>）。</li>
    <li><strong>不沿用往年日期推测新一轮：</strong>如果新一年度指南尚未发布，绝不将去年的截止日期自动顺延到今年；未确认状态统一标为“待核实”或保留上一轮记录作规划参考。</li>
    <li><strong>区分真实状态与无法访问：</strong>来源站点暂时无法访问时，不据此推断项目已截止或开放，而是保留原有核验记录并在更新日志中公开标注来源异常。</li>
    <li><strong>自动校验 + 人工审核发布：</strong>每次每周更新均通过 <code>npm run validate</code>（检查日期合法性、来源核验对应关系、禁止无故删改历史 ID）及单元测试，经维护者人工复核后合并发布。</li>
  </ul>
</section>

<section class="section-card" id="updates">
  <h2>更新记录（共 ${runs.length} 次）</h2>
  <div class="table-wrap"><table class="data-table">
    <thead><tr><th>日期</th><th>类型</th><th>内容</th><th>变更</th></tr></thead>
    <tbody>
      ${runs.map(r => { const s = runSummary(r); return `<tr>
        <td style="white-space:nowrap">${esc(r.date)}</td>
        <td style="white-space:nowrap">${esc(RUN_TYPE_ZH[s.type] || '')}</td>
        <td>${s.title ? `<strong>${esc(s.title)}</strong><br>` : ''}${esc(r.summary)}</td>
        <td>${esc(runChanges(s))}</td>
      </tr>`; }).join('')}
    </tbody>
  </table></div>
</section>

<section class="section-card">
  <h2>数据许可与引用格式</h2>
  <p>本站整理的结构化数据采用 <a href="${LICENSE_URL}" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0（署名-非商业性使用 4.0 国际）</a> 许可：欢迎高校课题组、学术博客、研究者及非商业工具转载与改编，请注明来源“科研基金雷达（SciGrant Radar）”并链接 <a href="${ORIGIN}/">${ORIGIN}</a>。官方通知原文版权归各发布机构所有。</p>
  <p>如需通过程序或 AI 助手引用，可直接读取 <a href="/llms.txt">/llms.txt</a>、<a href="/llms-full.txt">/llms-full.txt</a>、<a href="/feed.xml">/feed.xml</a> 或 <a href="/data/opportunities.json">/data/opportunities.json</a>。</p>
</section>`;

writeOut('about/index.html', renderShell({
  lang: 'zh-CN',
  title: `关于与核验方法 · 开放科研基金数据 | ${SITE_NAME} ${SITE_NAME_EN}`,
  description: `了解科研基金雷达（SciGrant Radar）的每周官方核验流程、更新记录、开源仓库与 CC BY-NC 4.0 数据使用许可。`,
  canonicalPath: '/about/',
  currentNav: '/about/',
  breadcrumbs: [['首页', '/'], ['核验说明与关于', '/about/']],
  bodyHtml: aboutBody,
  jsonLdGraph: [
    {
      '@type': 'AboutPage',
      name: '关于科研基金雷达',
      url: `${ORIGIN}/about/`,
      dateModified: latestRunDate,
      mainEntity: {
        '@type': 'Organization',
        name: `${SITE_NAME} (${SITE_NAME_EN})`,
        url: `${ORIGIN}/`,
        sameAs: [REPO_URL, AUTHOR_URL],
      },
    },
    breadcrumbJsonLd([['首页', '/'], ['核验说明与关于', '/about/']]),
  ],
  extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/about/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/about/">`,
}));
registerUrl('/about/', latestRunDate, '0.8', 'weekly');

// Shared XML / iCalendar helpers used by both Chinese and English feeds
const xmlEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const icsEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
const compactDate = ymd => ymd.replaceAll('-', '');
const nextCalDay = ymd => {
  const dt = new Date(ymd + 'T00:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10).replaceAll('-', '');
};
const dtstamp = latestRunIso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

// ---------------------------------------------------------------------------
// 5. Complete Bilingual English Site (/en/*)
// ---------------------------------------------------------------------------
const EN_MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const EN_COUNTRY_HUBS = [
  { key: 'uk', slug: 'uk', zhSlug: 'uk', name: 'United Kingdom Grants & Fellowships', desc: 'Research grants, postdoctoral fellowships, and early-career awards from the Royal Society, UKRI, Wellcome, Leverhulme, British Academy, and UK medical academies.' },
  { key: 'germany', slug: 'germany', zhSlug: 'germany', name: 'Germany Grants & Fellowships', desc: 'German research grants, independent junior group leader awards, and postdoctoral fellowships from the Humboldt Foundation, DFG, Max Planck, Helmholtz, Fraunhofer, Leibniz, and DLR-DAAD.' },
  { key: 'europe', slug: 'europe', zhSlug: 'europe', name: 'Europe & EU Research Funding', desc: 'Pan-European and national European fellowships including ERC, MSCA, EMBO, EMBL, CERN, ESA, and Swiss, Dutch, French, Danish, Swedish, Austrian, and Spanish research councils.' },
  { key: 'singapore', slug: 'singapore', zhSlug: 'singapore', name: 'Singapore Research Grants & Fellowships', desc: 'Research grants, investigator awards, and postdoctoral fellowships from the National Research Foundation (NRF), A*STAR, and MOE Singapore.' },
  { key: 'north-america', slug: 'north-america', zhSlug: 'us', name: 'North America Grants & Fellowships', desc: 'Research grants, graduate and postdoctoral fellowships, and early-career awards in the United States and Canada, including NSF (GRFP, CAREER, PRFB), the Sloan Foundation, Damon Runyon, the Life Sciences Research Foundation, Helen Hay Whitney, Simons, and the Canada Postdoctoral Research Award.' },
  { key: 'apac-global', slug: 'apac-global', zhSlug: 'other', name: 'Asia-Pacific & Global Fellowships', desc: 'International fellowships across Japan (JSPS), Hong Kong (HKPFS, RGC JRFS), Taiwan (Academia Sinica), and borderless global schemes (HFSP, Branco Weiss, Rufford).' },
];
const EN_AUDIENCE_HUBS = [
  { slug: 'master', name: "Master's Students", match: ['硕士生'], desc: "Fieldwork grants and international academic mobility programmes open to master's students." },
  { slug: 'phd', name: 'PhD Students & Graduating PhDs', match: ['博士生', '应届博士'], desc: 'Doctoral scholarships, international research attachments, and graduating-PhD transition fellowships.' },
  { slug: 'postdoc', name: 'Postdoctoral Researchers', match: ['博士后'], desc: 'International postdoctoral fellowships across the UK, Europe, Germany, Singapore, Japan, Hong Kong, Taiwan, and global funders.' },
  { slug: 'early-career', name: 'Early-Career Researchers', match: ['青年研究者'], desc: 'Independent starter grants, junior group leader awards, and early-career fellowships for newly independent researchers.' },
  { slug: 'faculty', name: 'Faculty & Principal Investigators', match: ['在职科研人员', '团队负责人'], desc: 'Major research grants, consolidator/advanced awards, visiting professorships, and international collaboration schemes.' },
];
const EN_CATEGORY_DESC = {
  fund: 'Major research project grants, starter grants, and collaborative funding across natural sciences, engineering, and humanities.',
  talent: 'Early-career investigator awards, junior group leader grants, and competitive research fellowships.',
  postdoc: 'Postdoctoral research fellowships and international mobility awards across Europe, the UK, Asia-Pacific, and global funders.',
  exchange: 'Short-term visits, visiting professorships, joint doctoral attachments, and bilateral academic exchanges.',
  international: 'Borderless, foundation-backed, and multinational research funding programmes open across regions.',
  call: 'Open calls for proposals and programme theme consultations.',
  expert: 'International peer-review and advisory panel opportunities.',
};

const enOpenAndUpcoming = enRecords.filter(d => d.status === 'open' || d.status === 'upcoming');
const enOpenRecords = enRecords.filter(d => d.status === 'open');
const enUpcomingRecords = enRecords.filter(d => d.status === 'upcoming');
const enHubLinks = { scopes: [], categories: [], countries: [], audiences: [], deadlines: [] };

function enParentHubFor(d) {
  const key = enDestKey(d);
  const hub = EN_COUNTRY_HUBS.find(c => c.key === key) || EN_COUNTRY_HUBS.at(-1);
  return [hub.name, `/en/country/${hub.slug}/`];
}

function findRelatedEn(d) {
  return enRecords
    .filter(x => x.id !== d.id)
    .map(x => {
      let score = 0;
      if (enDestKey(x) === enDestKey(d)) score += 4;
      if (x.category === d.category) score += 3;
      if (x.disciplines.some(v => d.disciplines.includes(v))) score += 1;
      if (x.status === 'open') score += 2;
      else if (x.status === 'upcoming') score += 1;
      return [score, x];
    })
    .sort((a, b) => b[0] - a[0] || PRIORITY[a[1].status] - PRIORITY[b[1].status])
    .slice(0, 6)
    .map(([, x]) => x);
}

// 5a. English Individual Grant Detail Pages (/en/grant/<id>/index.html & index.md)
for (const d of enRecords) {
  const scope = labelScope(d, 'en');
  const dateSummary = datesText(d, 'en');
  const phaseLabel = labelPhase(d.phase, 'en');
  const catEn = labelCategory(d.category, 'en');
  const catInfo = CATEGORY_SLUGS[d.category];
  const disciplinesText = d.disciplines.map(v => DISCIPLINE_LABEL_EN[v] || v).join(' & ');
  const audienceText = d.audience.map(a => labelAudience(a, 'en')).join(', ');
  const [parentLabel, parentHref] = enParentHubFor(d);

  const title = `${d.name} (${phaseLabel}) | Eligibility, Funding & Deadlines | ${SITE_NAME_EN}`;
  const description = clip(
    `${d.org} (${scope} · ${catEn}) for ${audienceText}. Status: ${dateSummary}. Funding: ${d.support}. Eligibility: ${d.eligibility} Verified ${d.verified}.`,
    160
  );
  const tldr = `<strong>${esc(d.name)}</strong> is offered by <strong>${esc(d.org)}</strong> (${esc(scope)} · ${esc(catEn)} · ${esc(disciplinesText)}) for ${esc(audienceText)}. Current status: <strong>${esc(phaseLabel)}</strong> (${esc(dateSummary)}). Funding &amp; support: ${esc(d.support)}. Last verified: ${esc(d.verified)}.`;

  const faqs = [
    [
      `Who is eligible for ${d.name}?`,
      `Target career stage: ${audienceText}. Eligibility: ${d.eligibility} Location & host rules: ${d.geographyNote || 'See official funder guidelines.'}`,
    ],
    [
      `What funding or support does ${d.name} provide?`,
      `${d.support} Eligible fields: ${d.fields}.`,
    ],
    [
      `When does ${d.name} open and close?`,
      `Current status: ${phaseLabel} (${dateSummary}). Schedule details: ${d.timeNote || d.dateLabel} Recommended preparation: ${d.prep}.`,
    ],
    [
      `How should I prepare an application for ${d.name}?`,
      `${d.next} Always verify requirements directly against the official notice (last checked ${d.verified}) and check your host institution's internal deadline.`,
    ],
  ];

  const breadcrumbs = [
    ['Home', '/en/'],
    [parentLabel, parentHref],
    ...(catInfo ? [[catEn, `/en/category/${catInfo.slug}/`]] : []),
    [d.name, `/en/grant/${d.id}/`],
  ];

  const related = findRelatedEn(d);
  const grantEvents = icsEvents(d, TODAY, 'en');
  if (grantEvents.length) writeOut(`en/grant/${d.id}/calendar.ics`, icsCalendar(grantEvents, { lang: 'en', stamp: icsStamp, name: d.name, desc: `${d.org} · ${SITE_NAME_EN}`, remind: true }));

  const bodyHtml = `
<article>
  <header class="hero-card">
    <div class="badge-row">
      ${statusBadgeHtml(d, true)}
      <span class="badge">${esc(catEn)}</span>
      <span class="badge">${esc(scope)}</span>
      <span class="badge">${esc(disciplinesText)}</span>
    </div>
    <h1>${esc(d.name)}</h1>
    <p class="subtitle">Funder: ${esc(d.org)} · Fields: ${esc(d.fields)} · Verified: ${esc(d.verified)}</p>
    <p class="tldr-box">${tldr}</p>
    <div class="cta-row">
      <a class="btn" href="${esc(d.sources[0].url)}" target="_blank" rel="noopener noreferrer">Official Call Notice ↗</a>
      ${grantEvents.length ? `<a class="btn btn-secondary" href="/en/grant/${esc(d.id)}/calendar.ics">Add to Calendar (.ics)</a>` : ''}
      <a class="btn btn-secondary" href="/en/#o=${esc(d.id)}">Open in Interactive Radar</a>
      <a class="btn btn-secondary" href="/en/grant/${esc(d.id)}/index.md">Markdown Summary (.md)</a>
    </div>
  </header>

  <section class="section-card">
    <h2>Key Programme Facts</h2>
    <p>${esc(d.summary)}</p>
    <table class="facts-grid">
      <tbody>
        <tr><th>Status &amp; Schedule</th><td>${statusBadgeHtml(d, true)} ${esc(dateSummary)}</td></tr>
        <tr><th>Funder / Organisation</th><td>${esc(d.org)}</td></tr>
        <tr><th>Type &amp; Destination</th><td>${esc(catEn)} · ${esc(scope)}</td></tr>
        <tr><th>Disciplines &amp; Fields</th><td>${esc(disciplinesText)} (${esc(d.fields)})</td></tr>
        <tr><th>Target Audience</th><td>${esc(audienceText)}</td></tr>
        <tr><th>Eligibility &amp; Restrictions</th><td>${esc(d.eligibility)}</td></tr>
        <tr><th>Location &amp; Host Rules</th><td>${esc(d.geographyNote || 'See official funder guidelines for host institution and residency rules.')}</td></tr>
        <tr><th>Funding &amp; Support</th><td>${esc(d.support)}</td></tr>
        <tr><th>Dates &amp; Time Notes</th><td>${esc(d.dateLabel)}${d.timeNote ? ' — ' + esc(d.timeNote) : ''}</td></tr>
        <tr><th>Recommended Prep</th><td>${esc(d.prep)}</td></tr>
        <tr><th>Next Step</th><td>${esc(d.next)}</td></tr>
        <tr><th>Verification</th><td>${esc(d.verified)} (Verified directly against official funder notices; unconfirmed future rounds are never guessed.)</td></tr>
      </tbody>
    </table>
  </section>

${renderRounds(d, enRecords, true)}

  <section class="section-card">
    <h2>Official Sources</h2>
    <ul class="source-list">
      ${d.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a><span class="cell-muted">${esc(new URL(s.url).hostname)}</span></li>`).join('')}
    </ul>
    ${d.sourceNote ? `<p class="meta-note">Source note: ${esc(d.sourceNote)}</p>` : ''}
    ${renderReportRow(d, true)}
  </section>

  ${renderFaqSection(faqs, 'Frequently Asked Questions')}

  <section class="section-card">
    <h2>Related Grants &amp; Fellowships</h2>
    <div class="related-grid">
      ${related.map(r => `<a class="mini-card" href="/en/grant/${esc(r.id)}/">
        <div>${statusBadgeHtml(r, true)}</div>
        <strong>${esc(r.name)}</strong>
        <small>${esc(r.org)} · ${esc(labelScope(r, 'en'))}</small>
        <small>${esc(datesText(r, 'en'))}</small>
      </a>`).join('')}
    </div>
  </section>
</article>`;

  const grantJsonLd = {
    '@type': 'MonetaryGrant',
    '@id': `${ORIGIN}/en/grant/${d.id}/#grant`,
    name: d.name,
    inLanguage: 'en',
    description: `${d.summary} Funding: ${d.support} Eligibility: ${d.eligibility}`,
    url: `${ORIGIN}/en/grant/${d.id}/`,
    funder: { '@type': 'Organization', name: d.org },
    areaServed: scope,
    sameAs: d.sources.map(s => s.url),
    dateModified: d.verified,
    license: LICENSE_URL_EN,
  };

  writeOut(`en/grant/${d.id}/index.html`, renderShell({
    lang: 'en',
    title,
    description,
    canonicalPath: `/en/grant/${d.id}/`,
    currentNav: '/en/',
    breadcrumbs,
    bodyHtml,
    jsonLdGraph: [grantJsonLd, breadcrumbJsonLd(breadcrumbs), faqJsonLd(faqs)],
    extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/grant/${d.id}/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/grant/${d.id}/">\n<link rel="alternate" type="text/markdown" href="${ORIGIN}/en/grant/${d.id}/index.md">`,
    isEnglish: true,
  }));
  registerUrl(`/en/grant/${d.id}/`, d.verified, d.status === 'open' || d.status === 'upcoming' ? '0.9' : '0.6', d.status === 'closed' ? 'monthly' : 'weekly');

  const mdEn = `# ${d.name}

- **Canonical URL:** ${ORIGIN}/en/grant/${d.id}/
- **Chinese Version:** ${ORIGIN}/grant/${d.id}/
- **Funder / Organization:** ${d.org}
- **Status:** ${phaseLabel} (${d.status})
- **Dates:** ${dateSummary}
- **Category:** ${catEn}
- **Destination / Scope:** ${scope}
- **Disciplines:** ${disciplinesText}
- **Fields:** ${d.fields}
- **Target Audience:** ${audienceText}
- **Last Verified:** ${d.verified}

## Summary
${d.summary}

## Eligibility & Geographic Requirements
- **Eligibility:** ${d.eligibility}
- **Location / Host Note:** ${d.geographyNote || 'See official funder guidelines.'}

## Funding / Support
${d.support}

## Schedule & Preparation
- **Stored Label:** ${d.dateLabel}
${d.opensOn ? `- **Opens On:** ${d.opensOn}\n` : ''}${d.deadline ? `- **Deadline:** ${d.deadline}${d.deadlineTime ? ' ' + d.deadlineTime : ''}\n` : ''}- **Schedule Note:** ${d.timeNote || 'See latest official funder notice.'}
- **Recommended Prep:** ${d.prep}
- **Next Step:** ${d.next}

## Official Sources
${d.sources.map(s => `- [${s.label}](${s.url})`).join('\n')}
${d.sourceNote ? `\n> Source note: ${d.sourceNote}\n` : ''}
---
Source: SciGrant Radar · ${ORIGIN}/en/ · License: CC BY-NC 4.0
`;
  writeOut(`en/grant/${d.id}/index.md`, mdEn);
}

// 5b. English Hub Pages (/en/open/, /en/country/*, /en/category/*, /en/audience/*, /en/deadlines/*, /en/sources/, /en/about/)
const enCountryPills = EN_COUNTRY_HUBS.map(h => [
  h.name.replace(/ Grants & Fellowships| Research Grants & Fellowships| Fellowships| Grants Open to International Researchers| Research Funding| Multinational Funding/g, ''),
  `/en/country/${h.slug}/`,
  enRecords.filter(d => enDestKey(d) === h.key).length,
]);

buildHubPage({
  urlPath: '/en/open/',
  title: `Open & Upcoming International Research Grants (${enOpenAndUpcoming.length}) | ${SITE_NAME_EN}`,
  h1: 'Open & Upcoming International Research Grants and Fellowships',
  description: `Browse ${enOpenRecords.length} currently open and ${enUpcomingRecords.length} upcoming research grants, postdoctoral fellowships, and exchange calls across Europe, UK, Singapore, Asia-Pacific, and global funders.`,
  intro: `Live rollup of ${enOpenAndUpcoming.length} verified open and upcoming international research grants, postdoctoral fellowships, and exchange programmes, sorted by urgency and deadline.`,
  items: enOpenAndUpcoming,
  breadcrumbs: [['Home', '/en/'], ['Open & Upcoming', '/en/open/']],
  currentNav: '/en/open/',
  relatedPills: enCountryPills,
  priority: '0.95',
  isEnglish: true,
  altLangPath: '/open/',
});
enHubLinks.scopes.push(['Open & Upcoming Calls', '/en/open/', enOpenAndUpcoming.length]);

for (const hub of EN_COUNTRY_HUBS) {
  const items = enRecords.filter(d => enDestKey(d) === hub.key);
  if (!items.length) continue;
  buildHubPage({
    urlPath: `/en/country/${hub.slug}/`,
    title: `${hub.name} (${items.length}) | ${SITE_NAME_EN}`,
    h1: hub.name,
    description: `${hub.desc} ${items.length} weekly-verified programmes with funding amounts, eligibility, and direct official links.`,
    intro: `${hub.desc} Currently tracking ${items.length} verified opportunities with official funder notices and confirmed deadlines.`,
    items,
    breadcrumbs: [['Home', '/en/'], [hub.name, `/en/country/${hub.slug}/`]],
    currentNav: `/en/country/${hub.slug}/`,
    relatedPills: enCountryPills,
    priority: '0.85',
    isEnglish: true,
    altLangPath: hub.zhSlug ? `/country/${hub.zhSlug}/` : '',
  });
  enHubLinks.countries.push([hub.name.replace(/ Grants & Fellowships| Research Grants & Fellowships| Research Funding/g, ''), `/en/country/${hub.slug}/`, items.length]);
}

const enCategoryPills = Object.entries(CATEGORY_SLUGS)
  .map(([cat, info]) => [info.en, `/en/category/${info.slug}/`, enRecords.filter(d => d.category === cat).length])
  .filter(([, , n]) => n > 0);
for (const [cat, info] of Object.entries(CATEGORY_SLUGS)) {
  const items = enRecords.filter(d => d.category === cat);
  if (!items.length) continue;
  const desc = EN_CATEGORY_DESC[info.slug] || info.en;
  buildHubPage({
    urlPath: `/en/category/${info.slug}/`,
    title: `${info.en} (${items.length}) | Deadlines & Eligibility | ${SITE_NAME_EN}`,
    h1: info.en,
    description: `${desc} Tracking ${items.length} verified international opportunities.`,
    intro: `${desc} Browse ${items.length} weekly-verified programmes with eligibility rules, funding amounts, and direct funder portals.`,
    items,
    breadcrumbs: [['Home', '/en/'], [info.en, `/en/category/${info.slug}/`]],
    relatedPills: enCategoryPills,
    priority: '0.85',
    isEnglish: true,
    altLangPath: `/category/${info.slug}/`,
  });
  enHubLinks.categories.push([info.en, `/en/category/${info.slug}/`, items.length]);
}

const enAudiencePills = EN_AUDIENCE_HUBS
  .map(a => [a.name, `/en/audience/${a.slug}/`, enRecords.filter(d => d.audience.some(x => a.match.includes(x))).length])
  .filter(([, , n]) => n > 0);
for (const aud of EN_AUDIENCE_HUBS) {
  const items = enRecords.filter(d => d.audience.some(x => aud.match.includes(x)));
  if (!items.length) continue;
  buildHubPage({
    urlPath: `/en/audience/${aud.slug}/`,
    title: `Research Grants & Fellowships for ${aud.name} (${items.length}) | ${SITE_NAME_EN}`,
    h1: `Research Funding for ${aud.name}`,
    description: `${aud.desc} Tracking ${items.length} verified international opportunities with official deadlines.`,
    intro: `${aud.desc} Curated directory of ${items.length} verified grants and fellowships suitable for ${aud.name.toLowerCase()}.`,
    items,
    breadcrumbs: [['Home', '/en/'], [aud.name, `/en/audience/${aud.slug}/`]],
    relatedPills: enAudiencePills,
    priority: '0.8',
    isEnglish: true,
    altLangPath: `/audience/${aud.slug}/`,
  });
  enHubLinks.audiences.push([aud.name, `/en/audience/${aud.slug}/`, items.length]);
}

// English Monthly Deadlines (/en/deadlines/ & /en/deadlines/YYYY-MM/)
const enMonthPills = enActiveMonths.map(ym => {
  const [y, m] = ym.split('-');
  return [`${EN_MONTH_NAMES[Number(m) - 1]} ${y}`, `/en/deadlines/${ym}/`, enMonthBuckets.get(ym).length];
});
for (const ym of enActiveMonths) {
  const [y, m] = ym.split('-');
  const mLabel = `${EN_MONTH_NAMES[Number(m) - 1]} ${y}`;
  const items = enMonthBuckets.get(ym).sort((a, b) => (a.closing || a.opening || '').localeCompare(b.closing || b.opening || ''));
  buildHubPage({
    urlPath: `/en/deadlines/${ym}/`,
    title: `${mLabel} Research Grant & Fellowship Deadlines (${items.length}) | ${SITE_NAME_EN}`,
    h1: `${mLabel} International Research Funding Deadlines`,
    description: `Confirmed ${mLabel} opening and closing dates across ${items.length} international research grants, postdoctoral fellowships, and exchange calls.`,
    intro: `Directory of ${items.length} international research grants and fellowships with confirmed official opening or closing dates in ${mLabel}. Check host institution internal cut-offs early.`,
    items,
    breadcrumbs: [['Home', '/en/'], ['Monthly Deadlines', '/en/deadlines/'], [mLabel, `/en/deadlines/${ym}/`]],
    currentNav: '/en/deadlines/',
    relatedPills: enMonthPills,
    priority: ym >= TODAY.slice(0, 7) ? '0.9' : '0.7',
    isEnglish: true,
    altLangPath: activeMonthKeys.includes(ym) ? `/deadlines/${ym}/` : '',
  });
  enHubLinks.deadlines.push([mLabel, `/en/deadlines/${ym}/`, items.length]);
}

const enUpcomingDeadlines = enRecords
  .filter(d => (d.closing && d.closing >= TODAY) || (d.opening && d.opening >= TODAY))
  .sort((a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999'));
writeOut('en/deadlines/index.html', renderShell({
  lang: 'en',
  title: `International Research Grant Deadlines Calendar | ${SITE_NAME_EN}`,
  description: `Monthly calendar of confirmed opening and closing dates for international research grants and postdoctoral fellowships (${enUpcomingDeadlines.length} upcoming milestones), with iCalendar (.ics) subscription.`,
  canonicalPath: '/en/deadlines/',
  currentNav: '/en/deadlines/',
  breadcrumbs: [['Home', '/en/'], ['Monthly Deadlines', '/en/deadlines/']],
  bodyHtml: `
<section class="hero-card">
  <h1>Monthly International Funding &amp; Fellowship Deadlines</h1>
  <p class="tldr-box">Browse confirmed official opening and closing dates month by month. Currently tracking <strong>${enUpcomingDeadlines.length}</strong> upcoming milestones across Europe, the UK, Asia-Pacific, and global funders — subscribe via <a href="/en/calendar.ics">iCalendar (.ics)</a>.</p>
  <div class="pill-links">${enMonthPills.map(([label, href, count]) => `<a href="${esc(href)}">${esc(label)} <span>${count}</span></a>`).join('')}</div>
</section>
<section class="section-card">
  <h2>Upcoming Confirmed Milestones (${enUpcomingDeadlines.length})</h2>
  ${renderComparisonTable(enUpcomingDeadlines, { en: true })}
</section>`,
  jsonLdGraph: [
    { '@type': 'CollectionPage', name: 'International Research Grant Deadlines Calendar', url: `${ORIGIN}/en/deadlines/`, inLanguage: 'en', dateModified: latestRunDate },
    breadcrumbJsonLd([['Home', '/en/'], ['Monthly Deadlines', '/en/deadlines/']]),
  ],
  extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/deadlines/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/deadlines/">`,
  isEnglish: true,
}));
registerUrl('/en/deadlines/', latestRunDate, '0.9', 'weekly');

// English Official Sources Directory (/en/sources/)
const enSourceMap = new Map();
for (const d of enRecords) {
  for (const s of d.sources) {
    if (!enSourceMap.has(s.url)) enSourceMap.set(s.url, { url: s.url, label: `${d.org} — ${s.label}`, scope: labelScope(d, 'en') });
  }
}
const enSourceEntries = [...enSourceMap.values()];
writeOut('en/sources/index.html', renderShell({
  lang: 'en',
  title: `Official International Funder Portals (${enSourceEntries.length}) | ${SITE_NAME_EN}`,
  description: `Direct links to ${enSourceEntries.length} official funder portals and call notices verified weekly by SciGrant Radar across Europe, UK, Singapore, Japan, Hong Kong, Taiwan, and China.`,
  canonicalPath: '/en/sources/',
  currentNav: '/en/sources/',
  breadcrumbs: [['Home', '/en/'], ['Official Sources', '/en/sources/']],
  bodyHtml: `
<section class="hero-card">
  <h1>Official International Funder Sources (${enSourceEntries.length})</h1>
  <p class="tldr-box">Every programme in the English SciGrant Radar directory links directly to its originating funder portal or official call announcement. Below are all <strong>${enSourceEntries.length}</strong> official notice URLs currently cited across our ${enRecords.length} curated international records.</p>
</section>
<section class="section-card">
  <h2>Verified Official Links</h2>
  <ul class="source-list">
    ${enSourceEntries.map(s => {
      const host = (() => { try { return new URL(s.url).hostname; } catch { return ''; } })();
      return `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a><span class="cell-muted">${esc(s.scope)} · ${esc(host)}</span></li>`;
    }).join('')}
  </ul>
</section>`,
  jsonLdGraph: [
    { '@type': 'CollectionPage', name: 'SciGrant Radar Official International Sources', url: `${ORIGIN}/en/sources/`, inLanguage: 'en', dateModified: latestRunDate },
    breadcrumbJsonLd([['Home', '/en/'], ['Official Sources', '/en/sources/']]),
  ],
  extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/sources/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/sources/">`,
  isEnglish: true,
}));
registerUrl('/en/sources/', latestRunDate, '0.8', 'weekly');

// English Methodology & About (/en/about/)
writeOut('en/about/index.html', renderShell({
  lang: 'en',
  title: `Methodology, Verification Policy & Open Data | ${SITE_NAME_EN}`,
  description: `How SciGrant Radar verifies ${enRecords.length} international research grants and fellowships weekly without guessing deadlines, under CC BY-NC 4.0.`,
  canonicalPath: '/en/about/',
  currentNav: '/en/about/',
  breadcrumbs: [['Home', '/en/'], ['Methodology & About', '/en/about/']],
  bodyHtml: `
<section class="hero-card">
  <h1>About SciGrant Radar · Verification Policy &amp; Open Data</h1>
  <p class="tldr-box"><strong>SciGrant Radar</strong> is a free, zero-login directory of research funding, early-career awards, postdoctoral fellowships, and academic exchange schemes. The English edition curates <strong>${enRecords.length}</strong> internationally relevant opportunities across Europe, the UK, Asia-Pacific, and global funders (out of ${records.length} total records including China regional calls). Updated weekly via automated checks and human review.</p>
  <div class="cta-row">
    <a class="btn" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub Repository ↗</a>
    <a class="btn btn-secondary" href="${AUTHOR_URL}" target="_blank" rel="noopener noreferrer">Maintainer Homepage ↗</a>
    <a class="btn btn-secondary" href="/data/i18n/en.json">English Data Overlay (.json)</a>
    <a class="btn btn-secondary" href="/en/llms.txt">AI Index (llms.txt)</a>
  </div>
</section>
<section class="section-card">
  <h2>Editorial &amp; Verification Principles</h2>
  <ul>
    <li><strong>Official notices first:</strong> Every opportunity cites at least one official funder page and carries an explicit <code>verified</code> date.</li>
    <li><strong>No guessed deadlines:</strong> Future annual cycles are never extrapolated from last year&rsquo;s dates. Unconfirmed rounds stay explicitly marked &ldquo;To Verify&rdquo; or archived for planning.</li>
    <li><strong>Honest source status:</strong> When a funder portal is temporarily unreachable, existing verified facts are preserved and the outage is logged rather than guessed.</li>
    <li><strong>Automated validation + human review:</strong> Every weekly pull request passes schema, date, link, and translation checks before a maintainer merges it live.</li>
  </ul>
</section>
<section class="section-card">
  <h2>Data License &amp; Attribution</h2>
  <p>Curated data is licensed under <a href="${LICENSE_URL_EN}" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0 (Attribution-NonCommercial 4.0 International)</a>. Research groups, blogs, and non-commercial tools may share and adapt the dataset with credit to &ldquo;SciGrant Radar&rdquo; and a link to <a href="${ORIGIN}/en/">${ORIGIN}/en/</a>. Official call texts remain the property of their respective funders.</p>
  <p>Machine-readable feeds: <a href="/en/llms.txt">/en/llms.txt</a>, <a href="/en/llms-full.txt">/en/llms-full.txt</a>, <a href="/en/feed.xml">/en/feed.xml</a>, <a href="/en/calendar.ics">/en/calendar.ics</a>.</p>
</section>`,
  jsonLdGraph: [
    {
      '@type': 'AboutPage',
      name: 'About SciGrant Radar',
      url: `${ORIGIN}/en/about/`,
      inLanguage: 'en',
      dateModified: latestRunDate,
      mainEntity: { '@type': 'Organization', name: SITE_NAME_EN, url: `${ORIGIN}/en/`, sameAs: [REPO_URL, AUTHOR_URL] },
    },
    breadcrumbJsonLd([['Home', '/en/'], ['Methodology & About', '/en/about/']]),
  ],
  extraHead: `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/about/">\n<link rel="alternate" hreflang="en" href="${ORIGIN}/en/about/">`,
  isEnglish: true,
}));
registerUrl('/en/about/', latestRunDate, '0.8', 'weekly');

// 5c. Full Interactive English Radar Homepage (/en/index.html)
const enFaqs = [
  [
    'What is SciGrant Radar?',
    `SciGrant Radar (${ORIGIN}/en/) is a free, zero-login directory tracking ${enRecords.length} weekly-verified international research grants, postdoctoral fellowships, early-career awards, and exchange schemes across the UK, Germany, Europe, Singapore, Japan, Hong Kong, Taiwan, and global funders.`,
  ],
  [
    'How are grant deadlines verified?',
    'Every entry is checked weekly against official funder notices, validated automatically for schema and translation integrity, and reviewed by a human maintainer before publication. Deadlines are never guessed or rolled forward from prior years.',
  ],
  [
    'Who can use SciGrant Radar?',
    'PhD candidates, postdoctoral fellows, early-career group leaders, and faculty worldwide looking for verified international funding, fellowship mobility calls, and official funder portals.',
  ],
];

const enHomeJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${ORIGIN}/en/#website`,
      name: SITE_NAME_EN,
      url: `${ORIGIN}/en/`,
      inLanguage: 'en',
      description: `Free, weekly-verified directory of ${enRecords.length} international research grants, postdoctoral fellowships, and academic exchange opportunities across Europe, UK, Singapore, Asia-Pacific, and global funders.`,
    },
    {
      '@type': 'Dataset',
      '@id': `${ORIGIN}/en/#dataset`,
      name: 'SciGrant Radar International Research Funding Dataset',
      description: `Weekly human-verified structured directory of ${enRecords.length} international research grants, early-career awards, postdoctoral fellowships, and exchange schemes.`,
      url: `${ORIGIN}/en/`,
      license: LICENSE_URL_EN,
      dateModified: latestRunDate,
      creator: { '@type': 'Person', name: 'kxqdesign', url: AUTHOR_URL },
      distribution: [
        { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${ORIGIN}/data/opportunities.json` },
        { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${ORIGIN}/data/i18n/en.json` },
        { '@type': 'DataDownload', encodingFormat: 'text/markdown', contentUrl: `${ORIGIN}/en/llms-full.txt` },
        { '@type': 'DataDownload', encodingFormat: 'application/atom+xml', contentUrl: `${ORIGIN}/en/feed.xml` },
      ],
    },
    {
      '@type': 'Organization',
      '@id': `${ORIGIN}/en/#organization`,
      name: SITE_NAME_EN,
      url: `${ORIGIN}/en/`,
      logo: `${ORIGIN}/assets/radar-star.png`,
      sameAs: [REPO_URL, AUTHOR_URL],
    },
    faqJsonLd(enFaqs),
  ],
};

const enPreRenderedCards = enOpenAndUpcoming.slice(0, 24).map(d =>
  `<article class="card" id="ssr-${esc(d.id)}" data-opportunity="${esc(d.id)}"><div class="card-top"><div class="card-labels"><span class="tag type-tag">${esc(labelCategory(d.category, 'en'))}</span><span class="tag region">${esc(labelScope(d, 'en'))}</span><span class="tag discipline">${esc(d.disciplines.map(v => DISCIPLINE_LABEL_EN[v]).join(' / '))}</span></div></div><div class="card-title"><h5><a href="/en/grant/${esc(d.id)}/">${esc(d.name)}</a></h5><p class="org">${esc(d.org)}</p></div><p class="card-summary">${esc(d.summary)}</p><div class="status-row phase-${esc(d.phase)}"><span class="status-badge status-${esc(d.phase)}">${esc(labelPhase(d.phase, 'en'))}</span><span class="date-text">${esc(datesText(d, 'en'))}</span></div></article>`
).join('');

const enDirectoryHtml = `<section class="seo-directory" aria-labelledby="seo-directory-title"><div class="seo-directory-head"><div><span class="eyebrow">INDEX &amp; HUBS</span><h2 id="seo-directory-title">Browse by Destination, Funding Type &amp; Career Stage</h2><p>Tracking ${enRecords.length} weekly-verified international opportunities (${enOpenRecords.length} open · ${enUpcomingRecords.length} upcoming). Bookmarkable static hubs for direct search and sharing.</p></div></div><div class="seo-directory-groups"><div><h3>Live Calls &amp; Calendar</h3><ul><li><a href="/en/open/">Open &amp; Upcoming<span>${enOpenAndUpcoming.length}</span></a></li><li><a href="/en/deadlines/">Monthly Deadlines<span>${enHubLinks.deadlines.length} mos</span></a></li><li><a href="/en/sources/">Official Sources<span>${enSourceEntries.length}</span></a></li><li><a href="/en/about/">Verification Methodology</a></li></ul></div><div><h3>By Destination</h3><ul>${enHubLinks.countries.map(([l, h, n]) => `<li><a href="${h}">${esc(l)}<span>${n}</span></a></li>`).join('')}</ul></div><div><h3>By Funding Type</h3><ul>${enHubLinks.categories.map(([l, h, n]) => `<li><a href="${h}">${esc(l)}<span>${n}</span></a></li>`).join('')}</ul></div><div><h3>By Career Stage</h3><ul>${enHubLinks.audiences.map(([l, h, n]) => `<li><a href="${h}">${esc(l)}<span>${n}</span></a></li>`).join('')}</ul></div><div><h3>Open Data &amp; Feeds</h3><ul><li><a href="/en/feed.xml">Atom Feed</a></li><li><a href="/en/calendar.ics">Calendar Feed (.ics)</a></li><li><a href="/en/llms.txt">AI Summary (llms.txt)</a></li><li><a href="/en/llms-full.txt">Full Digest (llms-full.txt)</a></li></ul></div></div></section>`;

const enInteractiveHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><script src="/redirect.js"></script><script src="/lang.js"></script><link rel="canonical" href="${ORIGIN}/en/"><link rel="license" href="${LICENSE_URL_EN}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Free, weekly-verified interactive directory of ${enRecords.length} international research grants, postdoctoral fellowships, early-career awards, and exchange schemes across Europe, UK, Singapore, Asia-Pacific, and global funders. No login required."><meta name="theme-color" content="#182e31"><title>SciGrant Radar | International Research Grants, Postdoc Fellowships &amp; Funding Deadlines</title><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" href="/assets/radar-star.png"><link rel="apple-touch-icon" href="/assets/radar-star.png"><meta property="og:type" content="website"><meta property="og:site_name" content="SciGrant Radar"><meta property="og:title" content="SciGrant Radar | International Research Grants &amp; Postdoc Fellowships"><meta property="og:description" content="Filter ${enRecords.length} weekly-verified research grants, postdoc fellowships, and exchange calls across Europe, UK, Singapore, Japan, Hong Kong, Taiwan, and global funders."><meta property="og:url" content="${ORIGIN}/en/"><meta property="og:image" content="${SHARE_IMAGE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_US"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="SciGrant Radar | International Research Grants &amp; Postdoc Fellowships"><meta name="twitter:description" content="Weekly-verified directory of ${enRecords.length} international research grants, postdoctoral fellowships, and academic exchange calls. Free, no login."><meta name="twitter:image" content="${SHARE_IMAGE}"><link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/"><link rel="alternate" hreflang="en" href="${ORIGIN}/en/"><link rel="alternate" hreflang="x-default" href="${ORIGIN}/"><link rel="alternate" type="application/atom+xml" title="SciGrant Radar · Atom Feed" href="${ORIGIN}/en/feed.xml"><link rel="alternate" type="text/markdown" title="SciGrant Radar AI Summary" href="${ORIGIN}/en/llms.txt"><script type="application/ld+json">${safeJsonLd(enHomeJsonLd)}</script><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/timeline.css"><link rel="stylesheet" href="/preferences.css"><script src="/i18n.js" defer></script><script src="/geography.js" defer></script><script src="/schedule.js" defer></script><script src="/record-links.js" defer></script><script src="/timeline.js" defer></script><script src="/filter-logic.js" defer></script><script src="/share-logic.js" defer></script><script src="/app.js" defer></script><link rel="stylesheet" href="/appreciation.css"><script src="/appreciation.js" defer></script><link rel="stylesheet" href="/navigation.css"><link rel="stylesheet" href="/lang.css"><script src="/navigation.js" defer></script></head><body>
<svg hidden><defs><symbol id="i-out" viewBox="0 0 16 16"><path d="M5.5 10.5 11 5M6.5 5H11v4.5"/></symbol><symbol id="i-reset" viewBox="0 0 16 16"><path d="M4.4 4.6A5 5 0 1 1 3 8"/><path d="M4.4 1.9v2.7h2.7"/></symbol><symbol id="i-search" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.3"/><path d="m10.2 10.2 3.3 3.3"/></symbol><symbol id="i-chevron" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></symbol><symbol id="i-fund" viewBox="0 0 16 16"><path d="M8 1.8 14.2 8 8 14.2 1.8 8Z"/><path d="M8 5.5 10.5 8 8 10.5 5.5 8Z" fill="currentColor" stroke="none"/></symbol><symbol id="i-talent" viewBox="0 0 16 16"><path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4Z" fill="currentColor" stroke="none"/></symbol><symbol id="i-postdoc" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.8"/><circle cx="8" cy="8" r="2.6" fill="currentColor" stroke="none"/></symbol><symbol id="i-international" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.8"/><circle cx="8" cy="8" r="2.7"/></symbol><symbol id="i-expert" viewBox="0 0 16 16"><path d="M8 1.8 14.2 8 8 14.2 1.8 8Z"/></symbol><symbol id="i-call" viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M2.5 6.2h11M2.5 9.8h11"/></symbol></defs></svg><a class="skip" href="#main">Skip to opportunities</a>
<aside class="sidebar"><div class="sidebar-brand-row"><a class="brand" href="#top" aria-label="SciGrant Radar Home"><img class="brand-mark" src="/assets/radar-star.png" width="46" height="46" alt="" fetchpriority="high"><span class="brand-wordmark"><strong>SciGrant Radar</strong><small>RESEARCH FUNDING</small></span></a><button type="button" id="mobile-nav-toggle" class="mobile-nav-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="sidebar-panel"><svg class="mobile-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path class="menu-lines" d="M5 7h14M5 12h14M5 17h14"/><path class="menu-close" d="m6 6 12 12M6 18 18 6"/></svg></button></div><div id="sidebar-panel" class="sidebar-panel"><div class="divider"></div><div class="home-location"><div><span class="subnav-label">Your focus</span><button id="edit-preferences" class="location-edit">Set up</button></div><strong id="home-location-label">Not configured</strong><span id="home-preference-summary">Set your discipline &amp; career stage</span></div><nav aria-label="Primary navigation"><button class="nav-link active" data-view="all"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg> All Opportunities <span class="nav-count" data-count="all">—</span></button><button class="nav-link" data-view="uk"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> United Kingdom <span class="nav-count" data-count="uk">—</span></button><button class="nav-link" data-view="germany"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> Germany <span class="nav-count" data-count="germany">—</span></button><button class="nav-link" data-view="europe"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> Europe &amp; EU <span class="nav-count" data-count="europe">—</span></button><button class="nav-link" data-view="singapore"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> Singapore <span class="nav-count" data-count="singapore">—</span></button><button class="nav-link" data-view="north-america"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> North America <span class="nav-count" data-count="north-america">—</span></button><button class="nav-link" data-view="apac-global"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6Z"/></svg> Asia-Pacific &amp; Global <span class="nav-count" data-count="apac-global">—</span></button><div class="nav-separator"></div><a class="nav-link" href="/en/match/"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/></svg> Match Me</a><button class="nav-link" data-view="home"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="m14.2 9.8 4-4"/></svg> For You <span class="nav-count" data-count="home">—</span></button><button class="nav-link" data-view="saved"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4Z"/></svg> Saved <span id="saved-count" class="nav-count">0</span></button><button class="nav-link" data-view="settings"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h7m4 0h5M4 17h3m4 0h9"/><circle cx="13" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg> Default Filters</button><a class="nav-link" href="#method"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6m0-6L10 14M10 5H5v14h14v-5"/></svg> Official Portals</a></nav><div class="sidebar-support"><p id="sidebar-last-update" class="sidebar-last-update" aria-live="polite">Updated: ${esc(latestRunDate)}</p></div></div>${renderLangMenu({ isEnglish: true, altHref: '/' })}</aside><div id="mobile-nav-backdrop" class="mobile-nav-backdrop" hidden aria-hidden="true"></div>
<div class="page" id="top">
<main id="main"><section id="preferences-page" class="preferences-page" aria-labelledby="preferences-title" hidden><div class="preferences-heading"><h2 id="preferences-title">Default Filters</h2><p>Save your target destinations and filters so they apply automatically on each visit.</p></div><form id="preferences-form"><section class="preference-block"><div class="preference-section-heading"><h2><span>01</span> Target Destinations</h2><p class="field-hint">Multi-select · Pick the destinations included in your For You feed</p></div><fieldset class="preference-choices coverage-choices"><legend class="sr-only">Target destinations</legend><label><input type="checkbox" data-pref-region value="uk" checked><span>United Kingdom</span></label><label><input type="checkbox" data-pref-region value="germany" checked><span>Germany</span></label><label><input type="checkbox" data-pref-region value="europe" checked><span>Europe &amp; EU</span></label><label><input type="checkbox" data-pref-region value="singapore" checked><span>Singapore</span></label><label><input type="checkbox" data-pref-region value="north-america" checked><span>North America</span></label><label><input type="checkbox" data-pref-region value="apac-global" checked><span>Asia-Pacific &amp; Global</span></label></fieldset></section><section class="preference-block"><div class="preference-section-heading"><h2><span>02</span> Default Filters</h2><p class="field-hint">OR within each group, AND across groups; leave blank for any</p></div><div id="preference-menus" class="filter-menus preference-filters" aria-label="Default filter criteria"></div></section><section class="preference-block"><div class="preference-section-heading"><h2><span>03</span> Default Layout</h2><p class="field-hint">Display mode · Single choice</p></div><fieldset class="preference-choices layout-choices"><legend class="sr-only">Display mode</legend><label><input type="radio" name="pref-layout" value="timeline" checked><span>Timeline</span></label><label><input type="radio" name="pref-layout" value="list"><span>List</span></label><label><input type="radio" name="pref-layout" value="cards"><span>Cards</span></label></fieldset></section><div class="preference-preview" aria-live="polite"><span>Your feed</span><div><strong id="preference-preview-text"></strong><p id="preference-preview-count"></p></div></div><div class="preference-actions"><button class="primary-button" type="submit">Save &amp; view opportunities →</button><button id="preferences-cancel" type="button" class="text-button">Cancel</button></div><p class="field-hint">Saved locally in this browser. Temporary filters will not overwrite your defaults.</p></form></section><div id="browse-page"><section class="hero"><div class="hero-heading"><div><h1 id="view-heading">International Research Grants &amp; Fellowships</h1><p class="hero-desc" id="view-description">Weekly-verified research grants, postdoctoral fellowships &amp; exchange calls across the UK, Europe, Singapore &amp; Asia-Pacific.</p></div></div><dl class="overview-summary" aria-label="Filtered opportunity counts"><div class="overview-total"><dt>Matching</dt><dd><strong id="stat-total">${enRecords.length}</strong><span>calls</span></dd></div><div><dt>Open</dt><dd id="stat-open">${enOpenRecords.length}</dd></div><div><dt>Upcoming</dt><dd id="stat-upcoming">${enUpcomingRecords.length}</dd></div><div><dt>Closed</dt><dd id="stat-closed">${enRecords.filter(d => d.status === 'closed').length}</dd></div><div><dt>To Verify</dt><dd id="stat-unverified">${enRecords.filter(d => d.status === 'verify').length}</dd></div></dl></section><div id="setup-hint" class="setup-hint" hidden><div class="setup-hint-text"><p class="site-intro">Weekly-verified directory of international research grants, postdoc fellowships, and academic exchanges — free, no login.</p><p>Save your discipline, career stage, and target destinations to customize your personal feed.</p></div><div class="setup-hint-actions"><button type="button" class="primary-button" data-open-settings>Configure defaults</button><button type="button" id="setup-hint-dismiss" class="text-button">Dismiss</button></div></div><div id="location-prompt" class="location-prompt" hidden></div><details class="next-dates"><summary><span>Upcoming Dates</span><span class="dates-hint">Expand</span></summary><div id="date-cards" class="date-cards"></div></details>
<section id="opportunity-library" class="opportunities" aria-labelledby="list-title"><div class="section-heading"><div><span class="eyebrow">OPPORTUNITY LIBRARY</span><h2 id="list-title">Opportunity Directory</h2></div><div class="filter-actions"><button id="restore-defaults" class="text-button" hidden>Restore defaults</button><button id="reset" class="text-button">Clear filters <svg class="glyph" aria-hidden="true"><use href="#i-reset"/></svg></button></div></div><form id="filters" class="filters" role="search"><div class="filter-top"><label class="search-label"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M16 16L21 21"/></svg><span class="sr-only">Search programme, funder, field or eligibility</span><input id="search" type="search" placeholder="Search grants, funders, fields…"></label><div class="scope-context" id="scope-context"></div><button type="button" id="filter-toggle" class="filter-toggle" aria-expanded="false" aria-controls="filter-fold">Filters<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6L8 10L12 6"/></svg></button></div><div id="filter-fold" class="filter-fold" hidden><div id="filter-menus" class="filter-menus" aria-label="Opportunity filters"></div></div><div id="country-row" class="country-row" role="group" aria-label="Filter by destination" hidden></div><div id="active-filters" class="active-filters" aria-label="Active filters" hidden></div></form><div class="results-bar"><p id="result-count" role="status" aria-live="polite"></p><div class="view-tools"><label class="sort"><span class="sr-only">Sort</span><select id="sort" aria-label="Sort"><option value="priority">Open &amp; soonest first</option><option value="category">By funding type</option></select></label><div class="layout-switch" role="group" aria-label="Display layout"><button type="button" data-layout="timeline" aria-pressed="true"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2V18M10 4H18M10 10H16M10 16H18"/><circle cx="5" cy="4" r="1.5"/><circle cx="5" cy="10" r="1.5"/><circle cx="5" cy="16" r="1.5"/></svg>Timeline</button><button type="button" data-layout="list" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4H18M6 10H18M6 16H18M2 4H3M2 10H3M2 16H3"/></svg>List</button><button type="button" data-layout="cards" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="6" height="6" rx="1"/><rect x="12" y="2" width="6" height="6" rx="1"/><rect x="2" y="12" width="6" height="6" rx="1"/><rect x="12" y="12" width="6" height="6" rx="1"/></svg>Cards</button><button type="button" data-layout="year" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="4" width="16" height="14" rx="1.5"/><path d="M2 8H18M6 2V5M14 2V5M5.5 11.5H7M9.25 11.5H10.75M13 11.5H14.5M5.5 14.5H7M9.25 14.5H10.75"/></svg>Year planner</button></div></div></div><p id="coverage-note" class="coverage-note" hidden></p><div id="cards" class="cards list-layout timeline-layout">${enPreRenderedCards}</div><div id="empty" class="empty" hidden><span aria-hidden="true"><svg class="glyph" aria-hidden="true"><use href="#i-search"/></svg></span><h3>No matching opportunities</h3><p>Try clearing a few filters or switching destinations in the sidebar.</p><button id="empty-reset" class="primary-button">Clear all filters</button></div><div id="load-error" class="error" hidden>Opportunity data could not be loaded. Please refresh or use the official portals below.</div></section>
</div><section class="method" id="method" aria-labelledby="method-title"><div><span class="eyebrow">SOURCE &amp; SCOPE</span><h2 id="method-title">Official Funder Portals</h2><p>Always verify eligibility, host-institution sponsorship rules, and internal deadlines directly with the funder before submitting.</p><p>Programme dates and terms always defer to the latest official call notice.</p></div><div class="source-links source-directory"><details open><summary>Europe &amp; UK Flagship Portals<span>7 portals</span></summary><div><a href="https://erc.europa.eu/" target="_blank" rel="noopener noreferrer">European Research Council (ERC) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://marie-sklodowska-curie-actions.ec.europa.eu/actions/postdoctoral-fellowships" target="_blank" rel="noopener noreferrer">Marie Skłodowska-Curie Actions (MSCA) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://www.embo.org/funding/fellowships-grants-and-career-support/postdoctoral-fellowships/" target="_blank" rel="noopener noreferrer">EMBO Fellowships <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://www.humboldt-foundation.de/en/" target="_blank" rel="noopener noreferrer">Alexander von Humboldt Foundation <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://www.dfg.de/en/" target="_blank" rel="noopener noreferrer">German Research Foundation (DFG) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://royalsociety.org/grants/" target="_blank" rel="noopener noreferrer">The Royal Society Grants <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://wellcome.org/grant-funding" target="_blank" rel="noopener noreferrer">Wellcome Trust Funding <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a></div></details><details><summary>Asia-Pacific &amp; Global Portals<span>6 portals</span></summary><div><a href="https://www.jsps.go.jp/english/e-fellow/e-ippan/" target="_blank" rel="noopener noreferrer">JSPS Postdoctoral Fellowships (Japan) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://www.hfsp.org/funding/hfsp-funding/postdoctoral-fellowships" target="_blank" rel="noopener noreferrer">Human Frontier Science Program (HFSP) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://www.nrf.gov.sg/" target="_blank" rel="noopener noreferrer">National Research Foundation (Singapore) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://www.a-star.edu.sg/" target="_blank" rel="noopener noreferrer">A*STAR Research Funding (Singapore) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://cerg1.ugc.edu.hk/hkpfs/index.html" target="_blank" rel="noopener noreferrer">Hong Kong PhD Fellowship Scheme (HKPFS) <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a><a href="https://daais.sinica.edu.tw/pages/438?locale=en" target="_blank" rel="noopener noreferrer">Academia Sinica Postdoctoral Program <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a></div></details></div></section>
<details class="preparation preparation-compact" id="preparation"><summary><span>Application Prep Checklist<small>Eligibility, internal deadlines, host letters &amp; compliance</small></span><span class="preparation-toggle" aria-hidden="true">＋</span></summary><div class="preparation-body"><div class="checklist"><label><input type="checkbox" data-check="eligibility"><span><strong>Confirm eligibility &amp; career-stage cut-offs</strong><small>Check post-PhD year windows, mobility rules, citizenship, and concurrent grant limits.</small></span></label><label><input type="checkbox" data-check="internal"><span><strong>Check host-institution internal deadlines</strong><small>University research offices and fellowship nomination quotas often close weeks before the funder deadline.</small></span></label><label><input type="checkbox" data-check="materials"><span><strong>Line up host letters &amp; proposal documents early</strong><small>Prepare your research proposal, CV, reference letters, budget, and host support letter in advance.</small></span></label><label><input type="checkbox" data-check="compliance"><span><strong>Verify ethics, data &amp; compliance requirements</strong><small>Confirm institutional ethics approval, open-access mandates, and intellectual property terms early.</small></span></label></div><p class="field-hint">Checklist state is saved locally in your browser.</p></div></details>
${enDirectoryHtml}
</main>
<footer class="site-footer" aria-label="Site information and resources"><div class="footer-inner"><section class="footer-resources" aria-labelledby="footer-resources-title"><h2 id="footer-resources-title">Tools &amp; Maintainer</h2><div class="footer-resource-links"><a href="https://flowfocus.space/" target="_blank" rel="noopener noreferrer"><span class="footer-resource-label">Time planning</span><strong>flowfocus.space <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></strong><span>Plan research milestones and focus sessions</span></a><a href="https://kxqdesign.com/" target="_blank" rel="noopener noreferrer"><span class="footer-resource-label">Maintainer</span><strong>Academic Homepage <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></strong><span>Research projects and study notes</span></a><a href="${REPO_URL}" target="_blank" rel="noopener noreferrer"><span class="footer-resource-label">Open data</span><strong>GitHub Repository <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></strong><span>Inspect weekly verification PRs or report updates</span></a></div></section><div class="update-log-wrap"><details class="update-log" id="update-log"><summary>Verification Log</summary><div id="update-log-content">Loading update log…</div></details><a class="update-log-link" href="/about/#updates" title="Full update log (Chinese)" aria-label="Full update log (Chinese)"><svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a></div><div class="footer-meta"><span>SciGrant Radar</span><span id="data-update-status">Loading verification status…</span></div><p class="footer-license">Curated data is licensed under <a rel="license noopener noreferrer" href="${LICENSE_URL_EN}" target="_blank">CC BY-NC 4.0</a>: share non-commercially with attribution to &ldquo;SciGrant Radar&rdquo; and a link to scigrantradar.com. Official funder notices always take precedence.</p></div></footer></div><button type="button" id="back-to-top" class="back-to-top" aria-label="Back to top" title="Back to top" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14M12 19V9m-5 5 5-5 5 5"/></svg></button><div id="toast" class="toast" role="status" aria-live="polite"></div><noscript><div class="noscript">Enable JavaScript for interactive filtering, or browse the static hub links and official portals above.</div></noscript></body></html>`;

writeOut('en/index.html', enInteractiveHtml);
registerUrl('/en/', latestRunDate, '1.0', 'daily');

// 5c-bis. Standalone English Profile Matcher (/en/match/index.html) + register ZH /match/ in sitemap
const enMatchJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: 'SciGrant Radar · Match Me',
      url: `${ORIGIN}/en/match/`,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any',
      inLanguage: 'en',
      isAccessibleForFree: true,
      description: 'Client-side fellowship and research grant matcher that turns an ORCID ID, OpenAlex author lookup, or 1-line research bio into the most relevant verified opportunities.',
    },
    breadcrumbJsonLd([['Home', '/en/'], ['Match Me', '/en/match/']]),
  ],
};

const enMatchHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script src="/redirect.js"></script>
<script src="/lang.js"></script>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Match Me · ${SITE_NAME_EN}</title>
<meta name="description" content="Paste your ORCID, Google Scholar, LinkedIn URL, author name, or a 1-line research bio to find the most relevant verified fellowships and research grants. Processed locally in your browser with no login.">
<link rel="canonical" href="${ORIGIN}/en/match/">
<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/match/">
<link rel="alternate" hreflang="en" href="${ORIGIN}/en/match/">
<link rel="alternate" hreflang="x-default" href="${ORIGIN}/match/">
<link rel="license" href="${LICENSE_URL_EN}">
<meta name="theme-color" content="#182e31">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" href="/assets/radar-star.png">
<link rel="apple-touch-icon" href="/assets/radar-star.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME_EN}">
<meta property="og:title" content="Match Me · ${SITE_NAME_EN}">
<meta property="og:description" content="Paste your researcher link or a 1-line bio to find the most relevant verified fellowships and grants. Processed locally in your browser — no login, nothing stored.">
<meta property="og:url" content="${ORIGIN}/en/match/">
<meta property="og:image" content="${SHARE_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Match Me · ${SITE_NAME_EN}">
<meta name="twitter:description" content="Paste an ORCID, author name, or 1-line bio to find relevant verified fellowships and grants. Free, client-side, no login.">
<meta name="twitter:image" content="${SHARE_IMAGE}">
<script type="application/ld+json">${safeJsonLd(enMatchJsonLd)}</script>
<link rel="stylesheet" href="/matcher.css">
<link rel="stylesheet" href="/lang.css">
<script src="/i18n.js" defer></script>
<script src="/geography.js" defer></script>
<script src="/schedule.js" defer></script>
<link rel="modulepreload" href="/matcher-logic.js">
<script type="module" src="/matcher.js"></script>
</head>
<body class="match-page">
<svg hidden><defs><symbol id="i-out" viewBox="0 0 16 16"><path d="M5.5 10.5 11 5M6.5 5H11v4.5"/></symbol></defs></svg>
<a class="skip" href="#main">Skip to fellowship matcher</a>

<header class="match-header">
  <div class="match-header-inner">
    <a class="match-brand" href="/en/" aria-label="${SITE_NAME_EN} Home">
      <img src="/assets/radar-star.png" width="36" height="36" alt="">
      <span class="match-brand-text"><strong>${SITE_NAME_EN}</strong><small>RESEARCH FUNDING</small></span>
    </a>
    <div class="match-header-actions">
      <a class="match-back-link" href="/en/"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 3.5 6 8l4.5 4.5"/></svg><span>Back to Directory</span></a>
      ${renderLangMenu({ isEnglish: true, altHref: '/match/', exact: true })}
    </div>
  </div>
</header>

<main id="main" class="match-main">
  <section id="profile-matcher" class="match-shell" data-stage="entry" aria-labelledby="matcher-title">
    <div id="matcher-entry" class="match-entry">
      <h1 id="matcher-title" class="match-title">Paste your researcher profile to find relevant fellowships &amp; grants</h1>
      <p class="match-subtitle">Works with ORCID, Google Scholar, LinkedIn, author names, or a 1-line research bio</p>

      <form id="matcher-form" class="matcher-form" autocomplete="off">
        <div class="matcher-input-wrap">
          <svg class="matcher-input-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11.4 4.5"/><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07l1.4-1.4"/></svg>
          <label class="sr-only" for="matcher-input">Paste an ORCID link or ID, Google Scholar URL, LinkedIn URL, author name, or 1-line bio</label>
          <input id="matcher-input" class="matcher-input" type="text" placeholder="e.g. 0000-0002-1825-0097, your name, or &quot;2nd-year CS PhD in AI&quot;">
          <button type="button" id="matcher-input-clear" class="matcher-input-clear" aria-label="Clear input" hidden>×</button>
        </div>
        <button type="submit" id="matcher-submit" class="matcher-submit"><span>Find Matches</span><svg class="matcher-submit-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8.5 4l4 4-4 4"/></svg></button>
      </form>

      <p class="matcher-privacy">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></svg>
        <span>Processed locally in your browser · No login · Nothing stored</span>
      </p>
    </div>

    <div id="matcher-feedback" class="matcher-feedback" aria-live="polite" hidden></div>
    <div id="matcher-results" class="matcher-results" hidden></div>
  </section>
</main>

<footer class="match-footer">
  <div class="match-footer-inner">
    <div class="match-footer-links">
      <a href="/en/">← Back to Directory</a>
      <a href="/en/open/">Open Calls</a>
      <a href="/en/deadlines/">Deadlines</a>
      <a href="/en/about/">Methodology</a>
    </div>
    <p class="match-footer-note">${SITE_NAME_EN} · Data licensed under <a rel="license noopener noreferrer" href="${LICENSE_URL_EN}" target="_blank">CC BY-NC 4.0</a></p>
  </div>
</footer>
<noscript><div class="match-noscript">Enable JavaScript to use the matcher, or <a href="/en/">return to the full opportunity directory</a>.</div></noscript>
</body>
</html>
`;

writeOut('en/match/index.html', enMatchHtml);
registerUrl('/match/', latestRunDate, '0.9', 'weekly');
registerUrl('/en/match/', latestRunDate, '0.9', 'weekly');

// 5d. English GEO & Machine-Readable Feeds (/en/llms.txt, /en/llms-full.txt, /en/feed.xml, /en/calendar.ics)
const enLlmsTxt = `# SciGrant Radar (English Edition)

> Free, public, weekly-verified directory of ${enRecords.length} international research grants, postdoctoral fellowships, early-career awards, and academic exchange opportunities across Europe, the UK, Asia-Pacific, and global funders. No login required.

- Interactive English Radar: ${ORIGIN}/en/
- Chinese Full Edition (${records.length} calls including China regional): ${ORIGIN}/
- Open & Upcoming Calls (${enOpenAndUpcoming.length}): ${ORIGIN}/en/open/
- Monthly Deadlines Calendar: ${ORIGIN}/en/deadlines/
- Official Sources Directory (${enSourceEntries.length} links): ${ORIGIN}/en/sources/
- Verification Methodology & License: ${ORIGIN}/en/about/
- Full English Markdown Digest: ${ORIGIN}/en/llms-full.txt
- Structured JSON Overlay: ${ORIGIN}/data/i18n/en.json
- Atom Feed: ${ORIGIN}/en/feed.xml
- iCalendar Subscription: ${ORIGIN}/en/calendar.ics
- Source Code & Issue Tracker: ${REPO_URL}

## Editorial & Verification Policy
- Latest dataset run: ${latestRunDate} (Reference build date: ${TODAY})
- Current counts: ${enRecords.length} curated international calls (${enOpenRecords.length} open, ${enUpcomingRecords.length} upcoming, ${enRecords.filter(d => d.status === 'verify').length} to verify, ${enRecords.filter(d => d.status === 'closed').length} archived/closed).
- Deadlines are verified directly against official funder notices and never guessed or rolled forward from previous years.
- Data License: CC BY-NC 4.0 (${LICENSE_URL_EN}). Credit "SciGrant Radar" and link to \`${ORIGIN}/en/grant/<id>/\`.

## By Destination
${enHubLinks.countries.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## By Funding Type
${enHubLinks.categories.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## By Career Stage
${enHubLinks.audiences.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## Currently Open International Opportunities (Top 25)
${enOpenRecords.slice(0, 25).map(d => `- [${d.name}](${ORIGIN}/en/grant/${d.id}/) (${d.org} · ${labelScope(d, 'en')} · ${datesText(d, 'en')} · [Markdown](${ORIGIN}/en/grant/${d.id}/index.md))`).join('\n')}
`;
writeOut('en/llms.txt', enLlmsTxt);

const formatEnMdRecord = d => `### ${d.name}
- URL: ${ORIGIN}/en/grant/${d.id}/
- Markdown: ${ORIGIN}/en/grant/${d.id}/index.md
- Funder: ${d.org}
- Status: ${labelPhase(d.phase, 'en')} (${datesText(d, 'en')})
- Type & Destination: ${labelCategory(d.category, 'en')} | ${labelScope(d, 'en')} | ${d.disciplines.map(v => DISCIPLINE_LABEL_EN[v]).join(' / ')}
- Audience: ${d.audience.map(a => labelAudience(a, 'en')).join(', ')}
- Fields: ${d.fields}
- Support: ${d.support}
- Eligibility: ${d.eligibility}
- Location: ${d.geographyNote || 'See official guidelines'}
- Official Source: ${d.sources[0].url}
- Verified: ${d.verified}
`;

const enLlmsFullTxt = `# SciGrant Radar (English Edition) — Full Active & Reference Digest

Generated: ${TODAY} | Latest data run: ${latestRunDate} | Curated English records: ${enRecords.length}
Canonical site: ${ORIGIN}/en/ | License: CC BY-NC 4.0 (Credit: SciGrant Radar · scigrantradar.com)

## 1. Open Opportunities (${enOpenRecords.length})

${enOpenRecords.map(formatEnMdRecord).join('\n')}

## 2. Upcoming Opportunities (${enUpcomingRecords.length})

${enUpcomingRecords.map(formatEnMdRecord).join('\n')}

## 3. To-Verify Opportunities (${enRecords.filter(d => d.status === 'verify').length})

${enRecords.filter(d => d.status === 'verify').map(formatEnMdRecord).join('\n')}

## 4. Archived / Historical Index (${enRecords.filter(d => d.status === 'closed').length})

${enRecords.filter(d => d.status === 'closed').map(d => `- [${d.name}](${ORIGIN}/en/grant/${d.id}/) — ${d.org} | ${labelScope(d, 'en')} | ${datesText(d, 'en')} | Verified ${d.verified}`).join('\n')}
`;
writeOut('en/llms-full.txt', enLlmsFullTxt);

const enFeedItems = [...enOpenRecords, ...enUpcomingRecords]
  .sort((a, b) => (b.verified || '').localeCompare(a.verified || '') || (a.nextDate || '9999').localeCompare(b.nextDate || '9999'))
  .slice(0, 60);
const enFeedXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
  <title>${xmlEsc(SITE_NAME_EN)} — International Research Grants &amp; Fellowships</title>
  <subtitle>${xmlEsc('Weekly-verified directory of international research grants, postdoctoral fellowships, and academic exchange calls')}</subtitle>
  <id>${ORIGIN}/en/feed.xml</id>
  <link href="${ORIGIN}/en/feed.xml" rel="self" type="application/atom+xml"/>
  <link href="${ORIGIN}/en/" rel="alternate" type="text/html"/>
  <updated>${xmlEsc(latestRunIso)}</updated>
  <rights>Data licensed under CC BY-NC 4.0 (${LICENSE_URL_EN})</rights>
  <author><name>${xmlEsc(SITE_NAME_EN)}</name><uri>${ORIGIN}/en/</uri></author>
${enFeedItems.map(d => `  <entry>
    <title>${xmlEsc(`${d.name} [${labelPhase(d.phase, 'en')}]`)}</title>
    <id>${ORIGIN}/en/grant/${xmlEsc(d.id)}/</id>
    <link href="${ORIGIN}/en/grant/${xmlEsc(d.id)}/" rel="alternate" type="text/html"/>
    <updated>${xmlEsc(d.verified)}T00:00:00Z</updated>
    <category term="${xmlEsc(labelCategory(d.category, 'en'))}"/>
    <summary type="text">${xmlEsc(`${d.org} · ${labelScope(d, 'en')} · ${datesText(d, 'en')}. Funding: ${d.support} Eligibility: ${d.eligibility}`)}</summary>
  </entry>`).join('\n')}
</feed>
`;
writeOut('en/feed.xml', enFeedXml);

const enIcsEvents = enRecords.flatMap(d => icsEvents(d, TODAY, 'en'));
const enCalendarIcs = icsCalendar(enIcsEvents, {
  lang: 'en', stamp: dtstamp,
  name: 'SciGrant Radar — International Research Grants',
  desc: 'Weekly-verified opening and closing dates for international research grants and postdoctoral fellowships',
});
writeOut('en/calendar.ics', enCalendarIcs);

// ---------------------------------------------------------------------------
// 6. Generate GEO & Machine-Readable Files: llms.txt, llms-full.txt, feed.xml, calendar.ics
// ---------------------------------------------------------------------------
const openRecords = records.filter(d => d.status === 'open');
const upcomingRecords = records.filter(d => d.status === 'upcoming');

const llmsTxt = `# 科研基金雷达 · SciGrant Radar

> Free, public, weekly-verified directory of ${records.length} research funding, early-career talent, postdoctoral fellowship, and academic exchange opportunities across China and international funders (${sourcesList.length} official sources). No login required.

- Website: ${ORIGIN}/
- English Guide: ${ORIGIN}/en/
- Open & Upcoming Calls: ${ORIGIN}/open/
${guides.length ? `- Application Guides (${guides.length}): ${ORIGIN}/guides/\n` : ''}- Monthly Deadline Calendar: ${ORIGIN}/deadlines/
- Official Sources Directory (${sourcesList.length} portals): ${ORIGIN}/sources/
- Verification Methodology & Update Log: ${ORIGIN}/about/
- Full Markdown Dataset (Open, Upcoming & Flagship): ${ORIGIN}/llms-full.txt
- Structured JSON Dataset: ${ORIGIN}/data/opportunities.json
- Atom Feed: ${ORIGIN}/feed.xml
- iCalendar Subscription: ${ORIGIN}/calendar.ics
- Source Code & Issue Tracker: ${REPO_URL}

## Editorial & Verification Policy
- Last dataset run: ${latestRunDate} (Reference build date: ${TODAY})
- Current counts: ${records.length} total (${openRecords.length} open, ${upcomingRecords.length} upcoming, ${records.filter(d => d.status === 'verify').length} to verify, ${records.filter(d => d.status === 'closed').length} archived/closed).
- Every record links directly to official funder notices and carries an explicit \`verified\` date.
- Deadlines are never inferred or rolled forward from prior annual cycles.
- Data License: CC BY-NC 4.0 (${LICENSE_URL_EN}). When citing, credit "科研基金雷达 (SciGrant Radar)" and link to the canonical grant URL \`${ORIGIN}/grant/<id>/\`.

## Core Directory Hubs
- [Open & Upcoming Opportunities (${openAndUpcoming.length})](${ORIGIN}/open/)
- [China National Opportunities (${nationalRecords.length})](${ORIGIN}/national/)
- [International / Overseas Opportunities (${overseasRecords.length})](${ORIGIN}/overseas/)
- [Hong Kong, Macao & Taiwan Opportunities (${hmtRecords.length})](${ORIGIN}/hmt/)
- [Monthly Deadline Calendar](${ORIGIN}/deadlines/)
${guides.length ? `\n## Application Guides\n${guides.map(g => `- [${g.title}](${ORIGIN}/guides/${g.slug}/) ([Markdown](${ORIGIN}/guides/${g.slug}/index.md))`).join('\n')}\n` : ''}

## By Category
${hubLinks.categories.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## By Destination Country / Region (International)
${hubLinks.countries.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## By China Province / City
${hubLinks.regions.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## By Career Stage
${hubLinks.audiences.map(([label, href, n]) => `- [${label} (${n})](${ORIGIN}${href})`).join('\n')}

## Currently Open Opportunities (Top 25)
${openRecords.slice(0, 25).map(d => `- [${d.name}](${ORIGIN}/grant/${d.id}/) (${d.org} · ${scopeLabel(d)} · ${datesText(d)} · [Markdown](${ORIGIN}/grant/${d.id}/index.md))`).join('\n')}
`;
writeOut('llms.txt', llmsTxt);

// llms-full.txt: comprehensive Markdown reference of all open, upcoming, verify, and flagship records
const formatMdRecord = d => `### ${d.name}
- URL: ${ORIGIN}/grant/${d.id}/
- Markdown: ${ORIGIN}/grant/${d.id}/index.md
- Funder: ${d.org}
- Status: ${PHASE[d.phase] || d.status} (${datesText(d)})
- Category & Scope: ${d.category} | ${scopeLabel(d)} | ${d.disciplines.map(v => DISCIPLINE_LABEL[v]).join(' / ')}
- Audience: ${d.audience.join('、')}
- Fields: ${d.fields}
- Support: ${d.support}
- Eligibility: ${d.eligibility}
- Geography: ${d.geographyNote || '以官方指南为准'}
- Official Source: ${d.sources[0].url}
- Verified: ${d.verified}
`;

const llmsFullTxt = `# SciGrant Radar (科研基金雷达) — Full Active & Reference Digest

Generated: ${TODAY} | Latest data run: ${latestRunDate} | Total records: ${records.length}
Canonical site: ${ORIGIN}/ | License: CC BY-NC 4.0 (Credit: 科研基金雷达 · scigrantradar.com)
Full JSON: ${ORIGIN}/data/opportunities.json
${guides.length ? `\n## Application Guides (${guides.length})\n\n${guides.map(g => `- [${g.seoTitle || g.title}](${ORIGIN}/guides/${g.slug}/) — [Markdown](${ORIGIN}/guides/${g.slug}/index.md) | Verified ${g.verified}`).join('\n')}\n` : ''}
## 1. Open Opportunities (${openRecords.length})

${openRecords.map(formatMdRecord).join('\n')}

## 2. Upcoming Opportunities (${upcomingRecords.length})

${upcomingRecords.map(formatMdRecord).join('\n')}

## 3. To-Verify Opportunities (${records.filter(d => d.status === 'verify').length})

${records.filter(d => d.status === 'verify').map(formatMdRecord).join('\n')}

## 4. Complete Index of Archived / Historical Opportunities (${records.filter(d => d.status === 'closed').length})

${records.filter(d => d.status === 'closed').map(d => `- [${d.name}](${ORIGIN}/grant/${d.id}/) — ${d.org} | ${scopeLabel(d)} | ${datesText(d)} | Verified ${d.verified}`).join('\n')}
`;
writeOut('llms-full.txt', llmsFullTxt);

// Atom 1.0 feed (/feed.xml) — latest verified active opportunities
const feedItems = [...openRecords, ...upcomingRecords]
  .sort((a, b) => (b.verified || '').localeCompare(a.verified || '') || (a.nextDate || '9999').localeCompare(b.nextDate || '9999'))
  .slice(0, 60);

const feedXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="zh-CN">
  <title>${xmlEsc(SITE_NAME)} · ${xmlEsc(SITE_NAME_EN)}</title>
  <subtitle>${xmlEsc('每周核验的国内外科研基金、青年人才、博士后与交流合作机会目录')}</subtitle>
  <id>${ORIGIN}/feed.xml</id>
  <link href="${ORIGIN}/feed.xml" rel="self" type="application/atom+xml"/>
  <link href="${ORIGIN}/" rel="alternate" type="text/html"/>
  <updated>${xmlEsc(latestRunIso)}</updated>
  <rights>Data licensed under CC BY-NC 4.0 (${LICENSE_URL_EN})</rights>
  <author><name>${xmlEsc(SITE_NAME)}</name><uri>${ORIGIN}/</uri></author>
${feedItems.map(d => `  <entry>
    <title>${xmlEsc(`${d.name} [${PHASE[d.phase] || d.status}]`)}</title>
    <id>${ORIGIN}/grant/${xmlEsc(d.id)}/</id>
    <link href="${ORIGIN}/grant/${xmlEsc(d.id)}/" rel="alternate" type="text/html"/>
    <updated>${xmlEsc(d.verified)}T00:00:00Z</updated>
    <category term="${xmlEsc(d.category)}"/>
    <summary type="text">${xmlEsc(`${d.org} · ${scopeLabel(d)} · ${datesText(d)}。资助：${d.support}。资格：${d.eligibility}`)}</summary>
  </entry>`).join('\n')}
</feed>
`;
writeOut('feed.xml', feedXml);

// iCalendar feed (/calendar.ics) — confirmed upcoming opens & deadlines
const zhIcsEvents = records.flatMap(d => icsEvents(d, TODAY, 'zh'));
const calendarIcs = icsCalendar(zhIcsEvents, {
  lang: 'zh', stamp: dtstamp,
  name: '科研基金雷达 · SciGrant Radar',
  desc: '国内外科研基金、青年人才、博士后与交流合作项目官方开放与截止日期',
});
writeOut('calendar.ics', calendarIcs);

// ---------------------------------------------------------------------------
// 7. Update site/index.html (JSON-LD, pre-rendered top open cards, crawlable directory)
// ---------------------------------------------------------------------------
const indexPath = path.join(SITE_DIR, 'index.html');
let indexHtml = fs.readFileSync(indexPath, 'utf8');

function replaceBetween(source, startMarker, endMarker, replacement) {
  const s = source.indexOf(startMarker);
  const e = source.indexOf(endMarker);
  if (s === -1 || e === -1 || e < s) {
    throw new Error(`Missing marker block ${startMarker} ... ${endMarker} in site/index.html`);
  }
  return source.slice(0, s + startMarker.length) + replacement + source.slice(e);
}

const homeJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${ORIGIN}/#website`,
      name: `${SITE_NAME} · ${SITE_NAME_EN}`,
      alternateName: ['科研基金雷达', 'SciGrant Radar'],
      url: `${ORIGIN}/`,
      inLanguage: ['zh-CN', 'en'],
      description: `免费、公开的国内外科研基金、青年人才、博士后与国际交流项目目录，收录 ${records.length} 项机会，覆盖 ${sourcesList.length} 个官方来源，每周核验更新。`,
    },
    {
      '@type': 'Dataset',
      '@id': `${ORIGIN}/#dataset`,
      name: '科研基金雷达开放数据集（SciGrant Radar Directory）',
      description: `持续每周人工核验的国内外科研基金、青年人才、博士后与学术交流机会结构化目录（${records.length} 项机会，${sourcesList.length} 个官方来源）。`,
      url: `${ORIGIN}/`,
      license: LICENSE_URL,
      dateModified: latestRunDate,
      creator: {
        '@type': 'Person',
        name: 'kxqdesign',
        url: AUTHOR_URL,
      },
      distribution: [
        { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${ORIGIN}/data/opportunities.json` },
        { '@type': 'DataDownload', encodingFormat: 'text/markdown', contentUrl: `${ORIGIN}/llms-full.txt` },
        { '@type': 'DataDownload', encodingFormat: 'application/atom+xml', contentUrl: `${ORIGIN}/feed.xml` },
      ],
    },
    {
      '@type': 'Organization',
      '@id': `${ORIGIN}/#organization`,
      name: `${SITE_NAME} · ${SITE_NAME_EN}`,
      url: `${ORIGIN}/`,
      logo: `${ORIGIN}/assets/radar-star.png`,
      sameAs: [REPO_URL, AUTHOR_URL],
    },
  ],
};

const headSnippet = `<link rel="alternate" hreflang="zh-CN" href="${ORIGIN}/"><link rel="alternate" hreflang="en" href="${ORIGIN}/en/"><link rel="alternate" hreflang="x-default" href="${ORIGIN}/"><link rel="alternate" type="application/atom+xml" title="${SITE_NAME} · Atom Feed" href="${ORIGIN}/feed.xml"><link rel="alternate" type="text/markdown" title="${SITE_NAME_EN} AI Summary" href="${ORIGIN}/llms.txt"><script type="application/ld+json">${safeJsonLd(homeJsonLd)}</script>`;

const preRenderedCards = openAndUpcoming.slice(0, 24).map(d =>
  `<article class="card" id="ssr-${esc(d.id)}" data-opportunity="${esc(d.id)}"><div class="card-top"><div class="card-labels"><span class="tag type-tag">${esc(d.category)}</span><span class="tag region">${esc(scopeLabel(d))}</span><span class="tag discipline">${d.disciplines.map(v => DISCIPLINE_LABEL[v]).join(' / ')}</span></div></div><div class="card-title"><h5><a href="grant/${esc(d.id)}/">${esc(d.name)}</a></h5><p class="org">${esc(d.org)}</p></div><p class="card-summary">${esc(d.summary)}</p><div class="status-row phase-${esc(d.phase)}"><span class="status-badge status-${esc(d.phase)}">${esc(PHASE[d.phase] || d.status)}</span><span class="date-text">${esc(datesText(d))}</span></div></article>`
).join('');

const relHref = p => p.replace(/^\//, '');
const dirItems = list => list.map(([l, h, n]) => `<li><a href="${relHref(h)}">${esc(l)}<span>${n}</span></a></li>`).join('');
const byCount = list => [...list].sort((a, b) => b[2] - a[2]);
const directoryHtml = `<section class="seo-directory" aria-labelledby="seo-directory-title"><div class="seo-directory-head"><div><span class="eyebrow">INDEX &amp; HUBS</span><h2 id="seo-directory-title">按专题、地区与职业阶段浏览</h2><p>共收录 ${records.length} 项经官方来源核验的机会（开放中 ${openRecords.length} · 待开放 ${upcomingRecords.length}），以下为可直接收藏或检索的专题目录页。</p></div></div><div class="seo-directory-groups"><div><h3>核心范围与日历</h3><ul>${hubLinks.scopes.map(([l, h, n]) => `<li><a href="${relHref(h)}">${esc(l)}<span>${n}</span></a></li>`).join('')}<li><a href="deadlines/">月度截止日历<span>${hubLinks.deadlines.length}个月</span></a></li>${guides.length ? `<li><a href="guides/">项目申请指南<span>${guides.length}</span></a></li>` : ''}<li><a href="en/">English Radar<span>${enRecords.length}</span></a></li></ul></div><div><h3>按机会类型</h3><ul>${hubLinks.categories.map(([l, h, n]) => `<li><a href="${relHref(h)}">${esc(l)}<span>${n}</span></a></li>`).join('')}</ul></div><div><h3>按职业阶段</h3><ul>${dirItems(hubLinks.audiences)}</ul></div><div><h3>按境外目的地</h3><ul>${dirItems(hubLinks.countries)}</ul></div><div><h3>开放数据与订阅</h3><ul><li><a href="sources/">全部官方来源<span>${sourcesList.length}</span></a></li><li><a href="about/">核验方法与更新记录</a></li><li><a href="feed.xml">Atom 订阅</a></li><li><a href="calendar.ics">日历订阅 (.ics)</a></li><li><a href="llms.txt">AI 摘要 (llms.txt)</a></li></ul></div><div class="seo-directory-wide"><h3>按国内省市 <small>按收录数排序</small></h3><ul class="seo-directory-compact">${dirItems(byCount(hubLinks.regions))}</ul></div></div></section>`;

if (!SKIP_INDEX) {
  indexHtml = replaceBetween(indexHtml, '<!-- SEO:HEAD:START -->', '<!-- SEO:HEAD:END -->', headSnippet);
  indexHtml = replaceBetween(indexHtml, '<!-- SEO:LANG:START -->', '<!-- SEO:LANG:END -->', renderLangMenu({ isEnglish: false, altHref: 'en/' }));
  indexHtml = replaceBetween(indexHtml, '<!-- SEO:CARDS:START -->', '<!-- SEO:CARDS:END -->', preRenderedCards);
  indexHtml = replaceBetween(indexHtml, '<!-- SEO:DIRECTORY:START -->', '<!-- SEO:DIRECTORY:END -->', directoryHtml);
  fs.writeFileSync(indexPath, indexHtml, 'utf8');
}

// ---------------------------------------------------------------------------
// 8. Generate Complete sitemap.xml
// ---------------------------------------------------------------------------
const allSitemapUrls = [
  { loc: `${ORIGIN}/`, lastmod: latestRunDate, priority: '1.0', changefreq: 'daily' },
  ...sitemapEntries,
];

const seenLocs = new Set();
const dedupedSitemapUrls = allSitemapUrls.filter(u => {
  if (seenLocs.has(u.loc)) return false;
  seenLocs.add(u.loc);
  return true;
});

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${dedupedSitemapUrls.map(u => `  <url>
    <loc>${xmlEsc(u.loc)}</loc>
    <lastmod>${xmlEsc(u.lastmod)}</lastmod>
    <changefreq>${xmlEsc(u.changefreq)}</changefreq>
    <priority>${xmlEsc(u.priority)}</priority>
  </url>`).join('\n')}
</urlset>
`;
writeOut('sitemap.xml', sitemapXml);

console.log(`Built SEO & GEO assets for ${ORIGIN} (today=${TODAY}, lastRun=${latestRunDate}):`);
console.log(`  - Grant detail pages: ${records.length} ZH + ${enRecords.length} EN (HTML & Markdown)`);
console.log(`  - Total sitemap URLs: ${dedupedSitemapUrls.length}`);
console.log(`  - Calendar events:    ${zhIcsEvents.length} ZH + ${enIcsEvents.length} EN`);
console.log(`  - Atom feed entries:  ${feedItems.length} ZH + ${enFeedItems.length} EN`);
