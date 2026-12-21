// Interactive frontend controller for the standalone SciGrant Radar Top-10 Matcher (/match/ & /en/match/).
// Pure browser ES module, zero external dependencies, full zh/en bilingual parity.
import {
  STAGES,
  STAGE_LABELS,
  parseProfileInput,
  fetchOrcidProfile,
  searchOpenAlexAuthors,
  profileFromOpenAlexAuthor,
  extractProfileFromText,
  computeSchedule,
  matchOpportunities,
} from './matcher-logic.js';

const IS_EN = typeof document !== 'undefined' && /^en\b/i.test(document.documentElement?.lang || '');
const LANG = IS_EN ? 'en' : 'zh';
const TOP_LIMIT = 10;

const TYPE_KEY = {
  '科研基金': 'fund',
  '青年人才': 'talent',
  '博士后': 'postdoc',
  '交流合作': 'exchange',
  '国际资助': 'international',
  '专家机会': 'expert',
  '指南征集': 'call',
};

const TEXT = {
  zh: {
    emptyHint: '请粘贴 ORCID 链接或 ID、Google Scholar / LinkedIn 链接、学者姓名，或输入一句研究简介。',
    loadingOrcid: id => `正在通过 ORCID (${id}) 与 OpenAlex 匹配你的 Top 10 机会…`,
    loadingOpenAlex: q => `正在 OpenAlex 中检索“${q}”…`,
    loadingData: '正在载入核验机会数据…',
    invalidOrcidLead: '该输入看起来不是完整的 16 位 ORCID 编号（格式如 0000-0002-1825-0097）。你可以直接检索 OpenAlex 学者姓名：',
    orcidErrorLead: '暂时无法直接读取该 ORCID 公开档案。你可以改为在 OpenAlex 检索姓名，或用一句话描述研究方向：',
    scholarLead: '浏览器受跨域与隐私策略限制，无法直接读取 Google Scholar 页面。直接输入你的学术姓名即可在 OpenAlex 检索：',
    linkedinLead: name => `已从 LinkedIn 链接提取姓名候选“${name}”，在 OpenAlex 找到以下学者（点击即可生成 Top 10 推荐）：`,
    linkedinEmptyLead: name => `LinkedIn 主页无法在浏览器直接读取，且 OpenAlex 暂未找到“${name}”。换个英文或拼音姓名试试，或用一句话简介直接匹配：`,
    linkedinNoSlugLead: '浏览器无法直接读取需登录的 LinkedIn 主页。输入你的学术姓名在 OpenAlex 检索，或直接用一句话简介匹配：',
    candidatesLead: q => `在 OpenAlex 找到与“${q}”匹配的学者，点击即可生成你的 Top 10 推荐：`,
    candidatesEmptyLead: q => `OpenAlex 暂未找到“${q}”。可换用英文或拼音全名重试，或用一句话描述你的研究方向：`,
    searchOpenAlexLabel: '学者姓名（OpenAlex）',
    searchOpenAlexPlaceholder: '输入英文或拼音姓名，例如 Wei Zhang',
    searchOpenAlexBtn: '检索作者',
    tryAnotherNameLabel: '都不是你？换个姓名检索：',
    toggleBioLabel: '或者，用一句话描述你的研究方向',
    toggleLinkedinBioLabel: '或者，粘贴 LinkedIn 简介 / 用一句话描述研究',
    pasteBioPlaceholder: '例如：在读计算机博士生，研究大模型与机器人，关注海外博士奖学金',
    linkedinBioPlaceholder: '粘贴 LinkedIn About / Experience 文本，或输入一句话简介（例如：德国在读 AI 博士生）',
    pasteBioBtn: '立即匹配 Top 10',
    candidateWorks: n => `${n} 篇论文`,
    dismissBtn: '收起',
    profileUnnamed: '已识别的研究者画像',
    sourceLabels: {
      orcid: 'ORCID + OpenAlex',
      openalex: 'OpenAlex 档案',
      bio: '本地简介解析',
      manual: '自定义画像',
    },
    restartBtn: '← 重新匹配',
    stageLabel: '职业阶段',
    disciplineLabel: '学科方向',
    regionLabel: '地域偏好',
    keywordsLabel: '研究关键词',
    discNatural: '自然科学与工程',
    discSocial: '社会科学与人文',
    scopeGlobal: '全球不限',
    scopeOverseas: '境外机会',
    scopeDomestic: '国内机会',
    addKeywordPlaceholder: '+ 添加关键词',
    addKeywordBtn: '添加',
    removeKeywordAria: kw => `移除关键词：${kw}`,
    resultsHeading: (shown, total) => total > shown
      ? `为你精选 Top ${shown} 机会（共匹配 ${total} 项）`
      : `为你精选 ${shown} 项高匹配机会`,
    resultsSub: '点击上方任意画像标签，可实时重新排序',
    filterAll: n => `全部 Top ${n}`,
    filterOpen: '当前开放',
    filterPlan: '提前规划',
    filterCheck: '值得核对',
    whyPrefix: '匹配理由',
    caveatPrefix: '资格提醒：',
    detailLink: '查看详情页 →',
    officialLink: '官方来源',
    noResults: '当前画像组合下暂无匹配机会。',
    noResultsHint: '试试切换地域偏好为“全球不限”、调整职业阶段或精简关键词。',
    noFilterResults: n => `当前筛选标签下暂无项目，可切回“全部 Top ${n}”查看。`,
    showAllTopBtn: n => `查看全部 Top ${n}`,
    resetBroadBtn: '切换为全球不限并重试',
    dataError: '暂时无法载入机会列表，请刷新页面后重试。',
  },
  en: {
    emptyHint: 'Paste an ORCID link or ID, Google Scholar or LinkedIn URL, author name, or a 1-line research bio.',
    loadingOrcid: id => `Fetching ORCID (${id}) & OpenAlex profile to rank your Top 10…`,
    loadingOpenAlex: q => `Searching OpenAlex for “${q}”…`,
    loadingData: 'Loading verified opportunities…',
    invalidOrcidLead: 'That does not look like a full 16-digit ORCID ID (format: 0000-0002-1825-0097). Search your name in OpenAlex below instead:',
    orcidErrorLead: 'Could not read that public ORCID record right now. Search your name in OpenAlex or describe your research in 1 line:',
    scholarLead: 'Browsers cannot read Google Scholar directly due to CORS & privacy limits. Search your name in OpenAlex below:',
    linkedinLead: name => `We searched OpenAlex using “${name}” from your LinkedIn link — click your profile to see your Top 10:`,
    linkedinEmptyLead: name => `LinkedIn profiles require sign-in and OpenAlex found no match for “${name}”. Try another published name or describe your research in 1 line:`,
    linkedinNoSlugLead: 'Browsers cannot read LinkedIn profiles directly. Search your name in OpenAlex below or describe your research in 1 line:',
    candidatesLead: q => `OpenAlex matches for “${q}” — click your profile to see your Top 10:`,
    candidatesEmptyLead: q => `No OpenAlex author matched “${q}”. Try your full published name or describe your research in 1 line:`,
    searchOpenAlexLabel: 'Author name (OpenAlex)',
    searchOpenAlexPlaceholder: 'e.g. Jane Doe',
    searchOpenAlexBtn: 'Search OpenAlex',
    tryAnotherNameLabel: 'Not listed above? Search another name:',
    toggleBioLabel: 'Or describe your research in 1 line',
    toggleLinkedinBioLabel: 'Or paste your LinkedIn bio / describe your research in 1 line',
    pasteBioPlaceholder: 'e.g. 2nd-year CS PhD student in Germany working on AI and machine learning',
    linkedinBioPlaceholder: 'Paste your LinkedIn About / Experience text, or a 1-line bio (e.g. PhD student in AI at TU Munich)',
    pasteBioBtn: 'Find Top 10',
    candidateWorks: n => `${n} works`,
    dismissBtn: 'Dismiss',
    profileUnnamed: 'Detected Researcher Profile',
    sourceLabels: {
      orcid: 'ORCID + OpenAlex',
      openalex: 'OpenAlex',
      bio: 'Local bio parser',
      manual: 'Custom profile',
    },
    restartBtn: '← Start over',
    stageLabel: 'Career stage',
    disciplineLabel: 'Discipline',
    regionLabel: 'Region',
    keywordsLabel: 'Keywords',
    discNatural: 'Natural & STEM',
    discSocial: 'Social & Humanities',
    scopeGlobal: 'Global',
    scopeOverseas: 'Overseas',
    scopeDomestic: 'Domestic China',
    addKeywordPlaceholder: '+ Add keyword',
    addKeywordBtn: 'Add',
    removeKeywordAria: kw => `Remove keyword: ${kw}`,
    resultsHeading: (shown, total) => total > shown
      ? `Top ${shown} recommendations (from ${total} eligible)`
      : `Top ${shown} ${shown === 1 ? 'recommendation' : 'recommendations'}`,
    resultsSub: 'Edit any profile pill above to re-rank your Top 10 instantly',
    filterAll: n => `All Top ${n}`,
    filterOpen: 'Open Now',
    filterPlan: 'Plan Ahead',
    filterCheck: 'Worth Checking',
    whyPrefix: 'Why it matches',
    caveatPrefix: 'Eligibility watch-out: ',
    detailLink: 'View grant details →',
    officialLink: 'Official notice',
    noResults: 'No strong matches for this exact profile combination.',
    noResultsHint: 'Try switching Region to Global, adjusting career stage, or trimming keywords.',
    noFilterResults: n => `None of your Top ${n} fall under this filter — switch back to see all Top ${n}.`,
    showAllTopBtn: n => `Show all Top ${n}`,
    resetBroadBtn: 'Switch to Global & retry',
    dataError: 'Could not load opportunity data. Please refresh and try again.',
  },
};

const T = TEXT[LANG];

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = url => (/^https?:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '#');

function getToday() {
  if (typeof window.shanghaiToday === 'function') return window.shanghaiToday();
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

function getGrantHref(id) {
  return (IS_EN ? '/en/grant/' : '/grant/') + encodeURIComponent(id) + '/';
}

function localizeFallback(d, dict) {
  if (typeof window.localizeRecord === 'function') return window.localizeRecord(d, dict, 'en');
  if (!dict || !dict[d.id]) return d;
  const tr = dict[d.id];
  const copy = { ...d };
  for (const key of ['name', 'org', 'fields', 'dateLabel', 'timeNote', 'summary', 'eligibility', 'support', 'prep', 'next', 'geographyNote', 'sourceNote']) {
    if (tr[key] !== undefined) copy[key] = tr[key];
  }
  if (Array.isArray(tr.sourceLabels) && Array.isArray(d.sources)) {
    copy.sources = d.sources.map((s, i) => ({ ...s, label: tr.sourceLabels[i] || s.label }));
  }
  return copy;
}

function formatCategory(cat) {
  if (IS_EN && typeof window.labelCategory === 'function') return window.labelCategory(cat, 'en');
  return cat || '';
}

function formatScope(rec) {
  if (IS_EN && typeof window.labelScope === 'function') return window.labelScope(rec, 'en');
  if (!IS_EN && typeof window.scopeLabel === 'function') return window.scopeLabel(rec);
  return rec.region || '';
}

function formatPhase(phase) {
  if (typeof window.labelPhase === 'function') return window.labelPhase(phase, LANG);
  const fallback = IS_EN
    ? { open: 'Open', soon: 'Closing Soon', upcoming: 'Upcoming', verify: 'To Verify', closed: 'Closed' }
    : { open: '开放中', soon: '即将截止', upcoming: '待开放', verify: '待核实', closed: '已截止' };
  return fallback[phase] || phase;
}

function formatDate(rec) {
  const scheduled = rec.phase ? rec : computeSchedule(rec, getToday());
  if (typeof window.datesText === 'function') return window.datesText(scheduled, LANG);
  return scheduled.dateLabel || '';
}

function stageLabel(stage) {
  return STAGE_LABELS?.[LANG]?.[stage] || STAGE_LABELS?.en?.[stage] || stage;
}

// Root-relative cached loader for verified opportunities matching the active site edition (/match/ vs /en/match/).
let recordsPromise = null;
function loadRecords() {
  if (recordsPromise) return recordsPromise;
  recordsPromise = (IS_EN
    ? Promise.all([
        fetch('/data/opportunities.json').then(r => { if (!r.ok) throw new Error('Data unavailable'); return r.json(); }),
        fetch('/data/i18n/en.json').then(r => { if (!r.ok) throw new Error('Translations unavailable'); return r.json(); }),
      ]).then(([rows, dict]) => rows.filter(d => Object.hasOwn(dict, d.id)).map(d => localizeFallback(d, dict)))
    : fetch('/data/opportunities.json').then(r => { if (!r.ok) throw new Error('Data unavailable'); return r.json(); })
  ).catch(err => {
    recordsPromise = null;
    throw err;
  });
  return recordsPromise;
}

function cloneProfile(p) {
  const disciplines = Array.isArray(p?.disciplines) && p.disciplines.length
    ? [...new Set(p.disciplines.filter(d => d === 'natural' || d === 'social'))]
    : ['natural', 'social'];
  const keywords = Array.isArray(p?.keywords)
    ? [...new Set(p.keywords.map(k => String(k || '').trim()).filter(Boolean))].slice(0, 14)
    : [];
  const validStages = Array.isArray(STAGES) && STAGES.length ? STAGES : ['masters', 'phd_student', 'phd_final', 'postdoc', 'early_career', 'faculty'];
  const stage = validStages.includes(p?.stage) ? p.stage : 'phd_student';
  const targetScope = ['global', 'overseas', 'domestic'].includes(p?.targetScope)
    ? p.targetScope
    : (IS_EN ? 'overseas' : 'global');
  return {
    source: p?.source || 'bio',
    displayName: p?.displayName || '',
    affiliation: p?.affiliation || '',
    orcid: p?.orcid || '',
    openAlexId: p?.openAlexId || '',
    stage,
    disciplines: disciplines.length ? disciplines : ['natural', 'social'],
    keywords,
    currentCountry: p?.currentCountry || '',
    currentProvince: p?.currentProvince || '',
    targetScope,
    targetRegions: Array.isArray(p?.targetRegions) ? [...p.targetRegions] : [],
    worksCount: p?.worksCount ?? null,
    confidence: p?.confidence || 'medium',
    notes: p?.notes || { zh: [], en: [] },
  };
}

function initMatcher() {
  const section = document.getElementById('profile-matcher');
  if (!section) return;

  const form = document.getElementById('matcher-form');
  const input = document.getElementById('matcher-input');
  const clearInputBtn = document.getElementById('matcher-input-clear');
  const submitBtn = document.getElementById('matcher-submit');
  const feedbackEl = document.getElementById('matcher-feedback');
  const resultsEl = document.getElementById('matcher-results');

  if (!form || !input || !feedbackEl || !resultsEl) return;

  let requestToken = 0;
  let activeProfile = null;
  let activeResults = null;
  let cachedRecords = null;
  let activeFilter = 'all';
  let lastCandidates = [];

  function setStage(stage) {
    section.dataset.stage = stage;
    if (stage === 'entry') {
      resultsEl.hidden = true;
      resultsEl.innerHTML = '';
    } else if (stage === 'resolving') {
      resultsEl.hidden = true;
      resultsEl.innerHTML = '';
      feedbackEl.hidden = false;
    } else if (stage === 'results') {
      feedbackEl.hidden = true;
      feedbackEl.innerHTML = '';
      resultsEl.hidden = false;
    }
  }

  function syncInputClear() {
    if (clearInputBtn) clearInputBtn.hidden = !input.value.trim();
  }

  function setBusy(busy) {
    if (submitBtn) submitBtn.disabled = busy;
  }

  function clearFeedback() {
    feedbackEl.hidden = true;
    feedbackEl.innerHTML = '';
    if (!activeProfile) setStage('entry');
  }

  function showLoadingSkeleton(message) {
    setStage('resolving');
    feedbackEl.innerHTML = `
      <div class="matcher-skeleton-wrap" role="status">
        <div class="matcher-loading-line">
          <span class="matcher-pulse-dot" aria-hidden="true"></span>
          <span>${esc(message)}</span>
        </div>
        <div class="matcher-skeleton-list" aria-hidden="true">
          <div class="matcher-skeleton-card"><div class="matcher-skel-bar is-title"></div><div class="matcher-skel-bar is-sub"></div><div class="matcher-skel-bar is-tags"></div></div>
          <div class="matcher-skeleton-card"><div class="matcher-skel-bar is-title"></div><div class="matcher-skel-bar is-sub"></div><div class="matcher-skel-bar is-tags"></div></div>
          <div class="matcher-skeleton-card"><div class="matcher-skel-bar is-title"></div><div class="matcher-skel-bar is-sub"></div><div class="matcher-skel-bar is-tags"></div></div>
        </div>
      </div>`;
  }

  function renderBioToggleHtml({ linkedinMode = false, expanded = false } = {}) {
    const toggleText = linkedinMode ? T.toggleLinkedinBioLabel : T.toggleBioLabel;
    const bioPlaceholder = linkedinMode ? T.linkedinBioPlaceholder : T.pasteBioPlaceholder;
    return `
      <div class="matcher-bio-toggle-wrap">
        <button type="button" class="matcher-bio-toggle" data-toggle-bio-panel aria-expanded="${expanded}" aria-controls="matcher-inline-bio-panel">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg>
          <span>${esc(toggleText)}</span>
        </button>
        <div id="matcher-inline-bio-panel" class="matcher-bio-panel" ${expanded ? '' : 'hidden'}>
          <textarea id="matcher-bio-input" class="matcher-bio-input" placeholder="${esc(bioPlaceholder)}" data-fallback-bio-input></textarea>
          <div class="matcher-bio-actions">
            <button type="button" class="matcher-btn-sm is-primary" data-fallback-bio-go>${esc(T.pasteBioBtn)}</button>
          </div>
        </div>
      </div>`;
  }

  function showGuidedStep({ lead, defaultName = '', linkedinMode = false, gentleWarn = false, focusName = true }) {
    setStage('resolving');
    feedbackEl.innerHTML = `
      <div class="matcher-guided${gentleWarn ? ' is-gentle-warn' : ''}">
        <div class="matcher-guided-head">
          <p class="matcher-guided-text">${esc(lead)}</p>
          <button type="button" class="matcher-ghost-btn" data-dismiss-feedback>${esc(T.dismissBtn)}</button>
        </div>
        <div class="matcher-guided-step">
          <label class="matcher-guided-label" for="matcher-oa-input">${esc(T.searchOpenAlexLabel)}</label>
          <div class="matcher-inline-row">
            <input id="matcher-oa-input" class="matcher-inline-input" type="text" value="${esc(defaultName)}" placeholder="${esc(T.searchOpenAlexPlaceholder)}" data-fallback-oa-input>
            <button type="button" class="matcher-btn-sm is-primary" data-fallback-oa-go>${esc(T.searchOpenAlexBtn)}</button>
          </div>
        </div>
        ${renderBioToggleHtml({ linkedinMode, expanded: false })}
      </div>`;
    if (focusName) {
      requestAnimationFrame(() => {
        const oaInput = feedbackEl.querySelector('[data-fallback-oa-input]');
        if (oaInput) oaInput.focus();
      });
    }
  }

  function showSimpleHint(text, { gentleWarn = false } = {}) {
    setStage('resolving');
    feedbackEl.innerHTML = `
      <div class="matcher-guided${gentleWarn ? ' is-gentle-warn' : ''}">
        <div class="matcher-guided-head">
          <p class="matcher-guided-text">${esc(text)}</p>
          <button type="button" class="matcher-ghost-btn" data-dismiss-feedback>${esc(T.dismissBtn)}</button>
        </div>
      </div>`;
  }

  function renderCandidatePicker({ query, candidates, linkedinMode = false }) {
    lastCandidates = candidates;
    if (!candidates.length) {
      showGuidedStep({
        lead: linkedinMode ? T.linkedinEmptyLead(query) : T.candidatesEmptyLead(query),
        defaultName: query,
        linkedinMode,
        gentleWarn: false,
        focusName: true,
      });
      return;
    }

    setStage('resolving');
    const lead = linkedinMode ? T.linkedinLead(query) : T.candidatesLead(query);
    const cardsHtml = candidates.map((c, idx) => {
      const affilParts = [c.affiliation, c.countryCode].filter(Boolean).join(' · ');
      const worksText = typeof c.worksCount === 'number' ? T.candidateWorks(c.worksCount) : '';
      const metaLine = [affilParts, worksText].filter(Boolean).join(' · ');
      const topics = Array.isArray(c.topics) ? c.topics.slice(0, 3) : [];
      return `
        <button type="button" class="matcher-candidate" data-select-candidate="${idx}">
          <span class="matcher-candidate-top">
            <span class="matcher-candidate-head">
              <span class="matcher-candidate-name">${esc(c.displayName || query)}</span>
              ${c.orcid ? '<span class="matcher-orcid-tag">ORCID</span>' : ''}
            </span>
            <span class="matcher-candidate-arrow" aria-hidden="true">→</span>
          </span>
          ${metaLine ? `<span class="matcher-candidate-meta">${esc(metaLine)}</span>` : ''}
          ${topics.length ? `<span class="matcher-candidate-topics">${topics.map(tp => `<span>${esc(tp)}</span>`).join('')}</span>` : ''}
        </button>`;
    }).join('');

    feedbackEl.innerHTML = `
      <div class="matcher-guided">
        <div class="matcher-guided-head">
          <p class="matcher-guided-text">${esc(lead)}</p>
          <button type="button" class="matcher-ghost-btn" data-dismiss-feedback>${esc(T.dismissBtn)}</button>
        </div>
        <div class="matcher-candidates-list">${cardsHtml}</div>
        <div class="matcher-candidates-alt">
          <label class="matcher-guided-label" for="matcher-oa-input">${esc(T.tryAnotherNameLabel)}</label>
          <div class="matcher-inline-row">
            <input id="matcher-oa-input" class="matcher-inline-input" type="text" placeholder="${esc(T.searchOpenAlexPlaceholder)}" data-fallback-oa-input>
            <button type="button" class="matcher-btn-sm" data-fallback-oa-go>${esc(T.searchOpenAlexBtn)}</button>
          </div>
          ${renderBioToggleHtml({ linkedinMode, expanded: false })}
        </div>
      </div>`;
  }

  function renderMatchCard(item, idx) {
    const rec = item.record;
    const rank = typeof item.rank === 'number' ? item.rank : idx + 1;
    const typeKey = TYPE_KEY[rec.category] || 'fund';
    const href = getGrantHref(rec.id);
    const official = Array.isArray(rec.sources) && rec.sources[0]?.url ? safeUrl(rec.sources[0].url) : '';
    const phase = rec.phase || rec.status || 'verify';
    const reasons = Array.isArray(item.reasons) ? item.reasons.slice(0, 4) : [];
    const caveats = Array.isArray(item.caveats) ? item.caveats.slice(0, 2) : [];

    return `
      <article class="matcher-card" data-type="${esc(typeKey)}" data-match-id="${esc(rec.id)}" data-match-rank="${rank}">
        <div class="matcher-card-top">
          <div class="matcher-card-tags">
            <span class="matcher-rank${rank <= 3 ? ' is-top' : ''}">#${rank}</span>
            <span class="tag type-tag">${esc(formatCategory(rec.category))}</span>
            <span class="tag region">${esc(formatScope(rec))}</span>
          </div>
          <div class="matcher-card-status">
            <span class="status-badge status-${esc(phase)}">${esc(formatPhase(phase))}</span>
            <span class="matcher-card-date">${esc(formatDate(rec))}</span>
          </div>
        </div>
        <h3 class="matcher-card-title"><a href="${esc(href)}">${esc(rec.name)}</a></h3>
        <p class="matcher-card-org">${esc(rec.org)}</p>
        ${reasons.length ? `<div class="matcher-reasons" aria-label="${esc(T.whyPrefix)}">${reasons.map(r => `<span class="matcher-reason-tag">${esc(r)}</span>`).join('')}</div>` : ''}
        ${caveats.length ? `<div class="matcher-caveats">${caveats.map(c => `<div class="matcher-caveat"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 5v3.5M8 11h.01"/></svg><span><strong>${esc(T.caveatPrefix)}</strong>${esc(c)}</span></div>`).join('')}</div>` : ''}
        <div class="matcher-card-foot">
          <a class="matcher-card-link" href="${esc(href)}">${esc(T.detailLink)}</a>
          ${official && official !== '#' ? `<a class="matcher-card-ext" href="${esc(official)}" target="_blank" rel="noopener noreferrer">${esc(T.officialLink)} <svg class="glyph" aria-hidden="true"><use href="#i-out"/></svg></a>` : ''}
        </div>
      </article>`;
  }

  function renderProfileEditor(profile) {
    const orderedStages = ['phd_student', 'phd_final', 'postdoc', 'early_career', 'faculty', 'masters'];
    const stages = orderedStages.filter(s => !Array.isArray(STAGES) || STAGES.includes(s));

    const stagePills = stages.map(s =>
      `<button type="button" class="matcher-pill" data-edit-stage="${esc(s)}" aria-pressed="${profile.stage === s}">${esc(stageLabel(s))}</button>`
    ).join('');

    const discOptions = [
      ['natural', T.discNatural],
      ['social', T.discSocial],
    ];
    const discPills = discOptions.map(([key, label]) =>
      `<button type="button" class="matcher-pill" data-toggle-discipline="${esc(key)}" aria-pressed="${profile.disciplines.includes(key)}">${esc(label)}</button>`
    ).join('');

    const scopeOptions = [
      ['global', T.scopeGlobal],
      ['overseas', T.scopeOverseas],
      ['domestic', T.scopeDomestic],
    ];
    const scopePills = scopeOptions.map(([key, label]) =>
      `<button type="button" class="matcher-pill" data-edit-scope="${esc(key)}" aria-pressed="${profile.targetScope === key}">${esc(label)}</button>`
    ).join('');

    const kwChips = profile.keywords.map(kw =>
      `<span class="matcher-kw-chip"><span>${esc(kw)}</span><button type="button" class="matcher-kw-remove" data-remove-keyword="${esc(kw)}" aria-label="${esc(T.removeKeywordAria(kw))}">×</button></span>`
    ).join('');

    return `
      <div class="matcher-profile-editor" aria-label="${esc(profile.displayName || T.profileUnnamed)}">
        <div class="matcher-editor-row">
          <span class="matcher-editor-label">${esc(T.stageLabel)}</span>
          <div class="matcher-pill-group" role="group" aria-label="${esc(T.stageLabel)}">${stagePills}</div>
        </div>
        <div class="matcher-editor-row">
          <span class="matcher-editor-label">${esc(T.disciplineLabel)}</span>
          <div class="matcher-pill-group" role="group" aria-label="${esc(T.disciplineLabel)}">${discPills}</div>
        </div>
        <div class="matcher-editor-row">
          <span class="matcher-editor-label">${esc(T.regionLabel)}</span>
          <div class="matcher-pill-group" role="group" aria-label="${esc(T.regionLabel)}">${scopePills}</div>
        </div>
        <div class="matcher-editor-row">
          <span class="matcher-editor-label">${esc(T.keywordsLabel)}</span>
          <div class="matcher-keywords">
            ${kwChips}
            <span class="matcher-kw-add">
              <input type="text" class="matcher-kw-input" placeholder="${esc(T.addKeywordPlaceholder)}" aria-label="${esc(T.addKeywordPlaceholder)}" data-add-keyword-input>
              <button type="button" class="matcher-kw-add-btn" data-add-keyword-btn>${esc(T.addKeywordBtn)}</button>
            </span>
          </div>
        </div>
      </div>`;
  }

  function renderResultsPanel() {
    if (!activeProfile || !activeResults) {
      setStage('entry');
      return;
    }

    setStage('results');

    // Strictly cap displayed items at TOP_LIMIT (10) using engine's topMatches.
    const rawTop = Array.isArray(activeResults.topMatches)
      ? activeResults.topMatches
      : [...(activeResults.openNow || []), ...(activeResults.planAhead || []), ...(activeResults.worthChecking || [])];
    const topMatches = rawTop.slice(0, TOP_LIMIT);

    const topCounts = activeResults.topCounts || {
      all: topMatches.length,
      openNow: topMatches.filter(i => i.bucket === 'openNow').length,
      planAhead: topMatches.filter(i => i.bucket === 'planAhead').length,
      worthChecking: topMatches.filter(i => i.bucket === 'worthChecking').length,
    };
    const totalEligible = typeof activeResults.totalEligible === 'number'
      ? activeResults.totalEligible
      : (activeResults.totalMatched ?? topMatches.length);

    if (activeFilter !== 'all' && !topCounts[activeFilter]) {
      activeFilter = 'all';
    }

    const visibleItems = activeFilter === 'all'
      ? topMatches
      : topMatches.filter(item => item.bucket === activeFilter);

    const identityName = activeProfile.displayName || T.profileUnnamed;
    const sourceBadge = T.sourceLabels[activeProfile.source] || T.sourceLabels.bio;
    const orcidLink = activeProfile.orcid
      ? `<a class="matcher-orcid-link" href="https://orcid.org/${esc(activeProfile.orcid)}" target="_blank" rel="noopener noreferrer">ORCID ${esc(activeProfile.orcid)}</a>`
      : '';
    const profileNotes = Array.isArray(activeProfile.notes?.[LANG]) ? activeProfile.notes[LANG].filter(Boolean) : [];
    const notesHtml = profileNotes.length
      ? `<p class="matcher-profile-notes">${esc(profileNotes.join(' · '))}</p>`
      : '';

    const filters = [
      ['all', T.filterAll(topMatches.length || TOP_LIMIT), topCounts.all],
      ['openNow', T.filterOpen, topCounts.openNow],
      ['planAhead', T.filterPlan, topCounts.planAhead],
    ];
    if (topCounts.worthChecking > 0) {
      filters.push(['worthChecking', T.filterCheck, topCounts.worthChecking]);
    }

    let listHtml = '';
    if (topMatches.length === 0) {
      listHtml = `
        <div class="matcher-empty">
          <p><strong>${esc(T.noResults)}</strong></p>
          <p>${esc(T.noResultsHint)}</p>
          ${activeProfile.targetScope !== 'global' ? `<button type="button" class="matcher-btn-sm is-primary" data-edit-scope="global">${esc(T.resetBroadBtn)}</button>` : ''}
        </div>`;
    } else if (visibleItems.length === 0) {
      listHtml = `
        <div class="matcher-empty">
          <p>${esc(T.noFilterResults(topMatches.length))}</p>
          <button type="button" class="matcher-btn-sm is-primary" data-matcher-filter="all">${esc(T.showAllTopBtn(topMatches.length))}</button>
        </div>`;
    } else {
      listHtml = `<div class="matcher-card-list">${visibleItems.map((item, idx) => renderMatchCard(item, idx)).join('')}</div>`;
    }

    resultsEl.innerHTML = `
      <div class="matcher-profile-bar">
        <div class="matcher-profile-head">
          <div class="matcher-profile-identity">
            <span class="matcher-profile-name">${esc(identityName)}</span>
            ${activeProfile.affiliation ? `<span class="matcher-profile-affil">${esc(activeProfile.affiliation)}</span>` : ''}
            <span class="matcher-source-badge">${esc(sourceBadge)}</span>
            ${orcidLink}
          </div>
          <button type="button" class="matcher-restart-btn" data-matcher-restart>${esc(T.restartBtn)}</button>
        </div>
        ${notesHtml}
        ${renderProfileEditor(activeProfile)}
      </div>

      <div class="matcher-results-header">
        <div>
          <h2 class="matcher-results-title">${esc(T.resultsHeading(topMatches.length, totalEligible))}</h2>
          <p class="matcher-results-sub">${esc(T.resultsSub)}</p>
        </div>
        ${topMatches.length > 0 ? `
          <div class="matcher-filter-chips" role="group" aria-label="${esc(T.filterAll(topMatches.length))}">
            ${filters.map(([key, label, count]) => `
              <button type="button" class="matcher-filter-chip" data-matcher-filter="${esc(key)}" aria-pressed="${activeFilter === key}">
                <span>${esc(label)}</span>
                <span class="matcher-chip-count">${count}</span>
              </button>`).join('')}
          </div>` : ''}
      </div>

      ${listHtml}`;
  }

  function rerankAndRender() {
    if (!activeProfile || !cachedRecords) return;
    activeResults = matchOpportunities(activeProfile, cachedRecords, {
      today: getToday(),
      lang: LANG,
      topLimit: TOP_LIMIT,
    });
    renderResultsPanel();
  }

  async function applyProfile(profile) {
    const token = ++requestToken;
    if (!cachedRecords) {
      showLoadingSkeleton(T.loadingData);
      try {
        cachedRecords = await loadRecords();
      } catch {
        if (token !== requestToken) return;
        showSimpleHint(T.dataError, { gentleWarn: true });
        return;
      }
      if (token !== requestToken) return;
    }
    activeProfile = cloneProfile(profile);
    activeFilter = 'all';
    rerankAndRender();
  }

  async function runOpenAlexLookup(query, { linkedinMode = false } = {}) {
    const q = String(query || '').trim();
    if (!q) return;
    const token = ++requestToken;
    setBusy(true);
    showLoadingSkeleton(T.loadingOpenAlex(q));
    try {
      const [authors, records] = await Promise.all([
        searchOpenAlexAuthors(q),
        cachedRecords ? Promise.resolve(cachedRecords) : loadRecords(),
      ]);
      if (token !== requestToken) return;
      cachedRecords = records;
      renderCandidatePicker({
        query: q,
        candidates: Array.isArray(authors) ? authors : [],
        linkedinMode,
      });
    } catch {
      if (token !== requestToken) return;
      showGuidedStep({
        lead: linkedinMode ? T.linkedinEmptyLead(q) : T.candidatesEmptyLead(q),
        defaultName: q,
        linkedinMode,
        gentleWarn: false,
        focusName: true,
      });
    } finally {
      if (token === requestToken) setBusy(false);
    }
  }

  async function runMatchFromInput(rawText) {
    const parsed = parseProfileInput(rawText);

    if (parsed.kind === 'empty') {
      showSimpleHint(T.emptyHint);
      input.focus();
      return;
    }

    if (parsed.kind === 'orcid') {
      if (!parsed.valid) {
        showGuidedStep({
          lead: T.invalidOrcidLead,
          gentleWarn: true,
          focusName: true,
        });
        return;
      }
      const token = ++requestToken;
      setBusy(true);
      showLoadingSkeleton(T.loadingOrcid(parsed.orcidId));
      try {
        const [profile, records] = await Promise.all([
          fetchOrcidProfile(parsed.orcidId),
          cachedRecords ? Promise.resolve(cachedRecords) : loadRecords(),
        ]);
        if (token !== requestToken) return;
        cachedRecords = records;
        activeProfile = cloneProfile(profile);
        activeFilter = 'all';
        rerankAndRender();
      } catch {
        if (token !== requestToken) return;
        showGuidedStep({
          lead: T.orcidErrorLead,
          gentleWarn: true,
          focusName: true,
        });
      } finally {
        if (token === requestToken) setBusy(false);
      }
      return;
    }

    if (parsed.kind === 'scholar') {
      showGuidedStep({
        lead: T.scholarLead,
        linkedinMode: false,
        gentleWarn: false,
        focusName: true,
      });
      return;
    }

    if (parsed.kind === 'linkedin') {
      if (parsed.nameGuess) {
        await runOpenAlexLookup(parsed.nameGuess, { linkedinMode: true });
      } else {
        showGuidedStep({
          lead: T.linkedinNoSlugLead,
          linkedinMode: true,
          gentleWarn: false,
          focusName: true,
        });
      }
      return;
    }

    if (parsed.kind === 'name') {
      await runOpenAlexLookup(parsed.text || parsed.raw, { linkedinMode: false });
      return;
    }

    // Default: bio / CV snippet -> deterministic local profile extraction
    const profile = extractProfileFromText(parsed.text || parsed.raw, { lang: LANG });
    await applyProfile(profile);
  }

  function startOver() {
    requestToken++;
    activeProfile = null;
    activeResults = null;
    activeFilter = 'all';
    feedbackEl.hidden = true;
    feedbackEl.innerHTML = '';
    setStage('entry');
    syncInputClear();
    input.focus();
    input.select?.();
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  }

  // Stage 1 form events
  input.addEventListener('input', () => {
    syncInputClear();
  });

  if (clearInputBtn) {
    clearInputBtn.addEventListener('click', () => {
      input.value = '';
      syncInputClear();
      clearFeedback();
      input.focus();
    });
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    runMatchFromInput(input.value);
  });

  // Stage 2 delegated interactions (guided step, bio toggle, OpenAlex candidate picker)
  feedbackEl.addEventListener('click', async e => {
    if (e.target.closest('[data-dismiss-feedback]')) {
      clearFeedback();
      input.focus();
      return;
    }

    const bioToggle = e.target.closest('[data-toggle-bio-panel]');
    if (bioToggle) {
      const panel = feedbackEl.querySelector('#matcher-inline-bio-panel');
      if (!panel) return;
      const opening = panel.hidden;
      panel.hidden = !opening;
      bioToggle.setAttribute('aria-expanded', String(opening));
      if (opening) {
        panel.querySelector('[data-fallback-bio-input]')?.focus();
      }
      return;
    }

    const oaBtn = e.target.closest('[data-fallback-oa-go]');
    if (oaBtn) {
      const oaInput = feedbackEl.querySelector('[data-fallback-oa-input]');
      if (oaInput && oaInput.value.trim()) {
        runOpenAlexLookup(oaInput.value.trim());
      } else if (oaInput) {
        oaInput.focus();
      }
      return;
    }

    const bioBtn = e.target.closest('[data-fallback-bio-go]');
    if (bioBtn) {
      const bioInput = feedbackEl.querySelector('[data-fallback-bio-input]');
      const bioText = bioInput?.value.trim();
      if (bioText) {
        input.value = bioText;
        syncInputClear();
        const profile = extractProfileFromText(bioText, { lang: LANG });
        await applyProfile(profile);
      } else if (bioInput) {
        bioInput.focus();
      }
      return;
    }

    const candBtn = e.target.closest('[data-select-candidate]');
    if (candBtn) {
      const idx = Number(candBtn.dataset.selectCandidate);
      const author = lastCandidates[idx];
      if (!author) return;
      if (author.orcid) {
        const token = ++requestToken;
        setBusy(true);
        showLoadingSkeleton(T.loadingOrcid(author.orcid));
        try {
          const [profile, records] = await Promise.all([
            fetchOrcidProfile(author.orcid),
            cachedRecords ? Promise.resolve(cachedRecords) : loadRecords(),
          ]);
          if (token !== requestToken) return;
          cachedRecords = records;
          activeProfile = cloneProfile(profile);
          activeFilter = 'all';
          rerankAndRender();
          return;
        } catch {
          if (token !== requestToken) return;
          // Graceful fallback to OpenAlex author metadata directly
        } finally {
          if (token === requestToken) setBusy(false);
        }
      }
      const profile = profileFromOpenAlexAuthor(author);
      await applyProfile(profile);
    }
  });

  feedbackEl.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.matches('[data-fallback-oa-input]')) {
      e.preventDefault();
      const val = e.target.value.trim();
      if (val) runOpenAlexLookup(val);
    } else if (e.target.matches('[data-fallback-bio-input]') && (e.ctrlKey || e.metaKey || e.target.tagName === 'INPUT')) {
      e.preventDefault();
      const val = e.target.value.trim();
      if (val) {
        input.value = val;
        syncInputClear();
        applyProfile(extractProfileFromText(val, { lang: LANG }));
      }
    }
  });

  // Stage 3 delegated interactions (editable profile pills, keywords, filter chips, start over)
  function addKeywordFromInput() {
    const kwInput = resultsEl.querySelector('[data-add-keyword-input]');
    if (!kwInput || !activeProfile) return;
    const val = kwInput.value.trim();
    if (!val) return;
    const exists = activeProfile.keywords.some(k => k.toLowerCase() === val.toLowerCase());
    if (!exists) {
      activeProfile.keywords = [...activeProfile.keywords, val];
      rerankAndRender();
      resultsEl.querySelector('[data-add-keyword-input]')?.focus();
    } else {
      kwInput.value = '';
    }
  }

  resultsEl.addEventListener('click', e => {
    if (e.target.closest('[data-matcher-restart]')) {
      startOver();
      return;
    }

    const stageBtn = e.target.closest('[data-edit-stage]');
    if (stageBtn && activeProfile) {
      activeProfile.stage = stageBtn.dataset.editStage;
      rerankAndRender();
      return;
    }

    const discBtn = e.target.closest('[data-toggle-discipline]');
    if (discBtn && activeProfile) {
      const val = discBtn.dataset.toggleDiscipline;
      const has = activeProfile.disciplines.includes(val);
      if (has && activeProfile.disciplines.length > 1) {
        activeProfile.disciplines = activeProfile.disciplines.filter(d => d !== val);
      } else if (!has) {
        activeProfile.disciplines = [...activeProfile.disciplines, val];
      }
      rerankAndRender();
      return;
    }

    const scopeBtn = e.target.closest('[data-edit-scope]');
    if (scopeBtn && activeProfile) {
      activeProfile.targetScope = scopeBtn.dataset.editScope;
      rerankAndRender();
      return;
    }

    const remKw = e.target.closest('[data-remove-keyword]');
    if (remKw && activeProfile) {
      const target = remKw.dataset.removeKeyword;
      activeProfile.keywords = activeProfile.keywords.filter(k => k !== target);
      rerankAndRender();
      return;
    }

    if (e.target.closest('[data-add-keyword-btn]')) {
      addKeywordFromInput();
      return;
    }

    const filterBtn = e.target.closest('[data-matcher-filter]');
    if (filterBtn) {
      activeFilter = filterBtn.dataset.matcherFilter;
      renderResultsPanel();
    }
  });

  resultsEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('[data-add-keyword-input]')) {
      e.preventDefault();
      addKeywordFromInput();
    }
  });

  syncInputClear();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMatcher, { once: true });
  } else {
    initMatcher();
  }
}
