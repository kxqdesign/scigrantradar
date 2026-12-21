'use strict';
// Lightweight zero-dependency i18n layer for SciGrant Radar.
// Detects language from <html lang="..."> (defaults to 'zh').
// Extensible: add new locale entries to I18N_STRINGS and matching site/data/i18n/<lang>.json files.
const SITE_LANG = (typeof document !== 'undefined' && /^en\b/i.test(document.documentElement?.lang || '')) ? 'en' : 'zh';

const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EN_MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const EN_LABELS = {
  phase: { upcoming: 'Upcoming', open: 'Open', soon: 'Closing Soon', closed: 'Closed', verify: 'To Verify' },
  status: { open: 'Open', upcoming: 'Upcoming', verify: 'To Verify', closed: 'Closed' },
  discipline: { natural: 'Natural Sciences & Engineering', social: 'Social Sciences & Humanities' },
  region: { '国内': 'China', '国际': 'International' },
  level: {
    national: 'China National',
    hmt: 'HK, Macao & Taiwan',
    province: 'Provincial / Municipal',
    city: 'City-level',
    joint: 'Cross-regional',
    overseas: 'International',
  },
  category: {
    '科研基金': 'Research Grant',
    '青年人才': 'Early-Career Talent',
    '博士后': 'Postdoc Fellowship',
    '交流合作': 'Academic Exchange',
    '国际资助': 'International Funding',
    '专家机会': 'Expert & Reviewer',
    '指南征集': 'Call for Proposals',
  },
  audience: {
    '在职科研人员': 'Researchers / Faculty',
    '团队负责人': 'Principal Investigators',
    '青年研究者': 'Early-Career Researchers',
    '博士生': 'PhD Students',
    '博士后': 'Postdocs',
    '应届博士': 'Graduating PhDs',
    '硕士生': "Master's Students",
  },
  country: {
    '英国': 'UK',
    '德国': 'Germany',
    '欧洲': 'Europe',
    '新加坡': 'Singapore',
    '日本': 'Japan',
    '瑞士': 'Switzerland',
    '荷兰': 'Netherlands',
    '法国': 'France',
    '西班牙': 'Spain',
    '奥地利': 'Austria',
    '瑞典': 'Sweden',
    '丹麦': 'Denmark',
    '挪威': 'Norway',
    '芬兰': 'Finland',
    '比利时': 'Belgium',
    '爱尔兰': 'Ireland',
    '意大利': 'Italy',
    '葡萄牙': 'Portugal',
    '波兰': 'Poland',
    '捷克': 'Czechia',
    '美国': 'United States',
    '加拿大': 'Canada',
    '澳大利亚': 'Australia',
    '韩国': 'South Korea',
    '香港': 'Hong Kong',
    '澳门': 'Macao',
    '台湾': 'Taiwan',
    '中国': 'China',
    '多国': 'Global',
    '其他': 'Other & Global',
  },
};

const I18N_STRINGS = {
  zh: {
    siteName: '科研基金雷达',
    all: '全部',
    allDisciplines: '全部学科',
    unsetArea: '尚未设置',
    unsetPrompt: '设置你的关注方向',
    change: '更改',
    setup: '设置',
    selectedCount: n => '已选 ' + n + ' 项',
    resultCount: (heading, n) => heading + ' · ' + n + ' 项',
    itemsCount: n => n + ' 项机会',
    nodesCount: n => n + ' 个节点',
    searchChip: q => '搜索：' + q,
    removeFilter: label => '移除筛选：' + label,
    clearFacet: (pref, label) => '清除' + (pref ? '默认' : '') + label + '筛选',
    multiSelect: label => label + ' · 多选',
    any: '不限',
    filterOptionsAria: (pref, label) => (pref ? '默认' : '') + label + '选项',
    save: '收藏',
    unsave: '取消收藏',
    savedToast: '已收藏',
    unsavedToast: '已取消收藏',
    prefsSavedToast: '默认配置已保存',
    storageWarning: '浏览器无法保存，当前选择仅在本次访问保留。',
    copySuccessToast: '已复制项目名、日期和链接',
    copyFallbackToast: '链接已显示在地址栏，可复制分享',
    loadErrorCount: '加载失败，请刷新重试',
    prepRowPrefix: '准备时间（建议） · ',
    cardSummaryLabel: '查看资格、资助与官方来源',
    detailsShort: '详情',
    viewDetailsAria: name => '查看详情：' + name,
    dtAudience: '职业阶段',
    dtPrep: '准备时间（建议）',
    dtFields: '适合领域',
    dtGeography: '地域要求',
    dtGeographyFallback: '以项目指南与依托单位要求为准。',
    dtEligibility: '资格与限制',
    dtSupport: '资助 / 参与形式',
    dtTimeNote: '日期与状态说明',
    dtNext: '下一步',
    newTabSr: '（新标签页）',
    shareButton: '分享这条机会',
    addToCalendar: '加入日历',
    reportCorrection: '报告更正',
    exportSaved: n => '导出收藏的日历 (.ics) · ' + n + ' 个日期',
    exportSavedNote: '只含已公布、尚未到来的开放日和截止日，截止日前一周提醒。',
    detailLink: '查看独立详情页 →',
    guideLink: '申请指南 →',
    sourceNotePrefix: '来源说明：',
    verifiedRow: date => '资料核验：' + date + ' · 原始指南优先',
    groupNatural: '自然科学',
    groupSocial: '社会科学（含人文）',
    groupBoth: '自然科学与社会科学均适用',
    groupHmt: '港澳台',
    groupChina: '中国（国际可申请）',
    groupInternational: '国际与跨国资助',
    layoutTimeline: '时间线',
    layoutList: '列表',
    layoutCards: '卡片',
    scopeDefault: '默认关注范围',
    scopeTemp: '临时筛选',
    scopeOtherRegions: '其他地区 · 临时浏览',
    scopeAllRegions: '全部机会',
    openNav: '打开菜单',
    closeNav: '关闭菜单',
    navMenuAria: '导航菜单',
    collapseRelated: '收起相关机会',
    expandRelated: '展开相关机会',
    lastUpdatePrefix: '上次更新：',
    tzSuffix: '（北京时间）',
    updateStatusPrefix: '每周收集，人工审核后发布 · ',
    lastCheckedPrefix: '最近检查 ',
    noRoutineCheck: '尚无例行检查记录',
    updateUnavailable: '更新记录暂不可用',
    updateReadError: '暂时无法读取，请稍后重试。',
    noUpdateLog: '尚无更新记录',
    runInit: '初始收录',
    runCorrection: '人工更正',
    runRoutine: '例行核查',
    runAdditions: '新增收录',
    runInitTitle: '首批数据上线',
    runRoutineTitle: (c, n) => '核查 ' + c + '/' + n + ' 个来源',
    runAdded: n => '新增 ' + n + ' 条',
    runUpdated: n => '修改 ' + n + ' 条',
    runNoChange: '无变动',
    filterDiscipline: ['学科', '全部学科'],
    filterLevel: ['机会范围', '全部范围'],
    filterCategory: ['机会类型', '全部类型'],
    filterAudience: ['职业阶段', '全部阶段'],
    filterStatus: ['申报状态', '全部状态'],
    dateKindOpening: '开放',
    dateKindClosing: '截止',
    prefSelectAtLeastOne: '请选择全国性、境外或一个省市。',
    prefLoading: '正在载入机会…',
    prefMatches: n => '当前收录中匹配 ' + n + ' 项机会。',
    prefNoMatches: '当前暂无匹配机会，可减少筛选条件。',
  },
  en: {
    siteName: 'SciGrant Radar',
    all: 'All',
    allDisciplines: 'All disciplines',
    unsetArea: 'Not configured',
    unsetPrompt: 'Set your discipline & career stage',
    change: 'Edit',
    setup: 'Set up',
    selectedCount: n => n + ' selected',
    resultCount: (heading, n) => heading + ' · ' + n + (n === 1 ? ' opportunity' : ' opportunities'),
    itemsCount: n => n + (n === 1 ? ' opportunity' : ' opportunities'),
    nodesCount: n => n + (n === 1 ? ' milestone' : ' milestones'),
    searchChip: q => 'Search: ' + q,
    removeFilter: label => 'Remove filter: ' + label,
    clearFacet: (pref, label) => 'Clear ' + (pref ? 'default ' : '') + label.toLowerCase() + ' filter',
    multiSelect: label => label + ' · Multi-select',
    any: 'Any',
    filterOptionsAria: (pref, label) => (pref ? 'Default ' : '') + label + ' options',
    save: 'Save',
    unsave: 'Unsave',
    savedToast: 'Saved',
    unsavedToast: 'Removed from saved',
    prefsSavedToast: 'Default filters saved',
    storageWarning: 'Browser storage is unavailable; selections apply to this session only.',
    copySuccessToast: 'Copied programme name, dates, and link',
    copyFallbackToast: 'Link placed in the address bar for copying',
    loadErrorCount: 'Failed to load data. Please refresh.',
    prepRowPrefix: 'Recommended prep · ',
    cardSummaryLabel: 'Eligibility, funding & official sources',
    detailsShort: 'Details',
    viewDetailsAria: name => 'View details: ' + name,
    dtAudience: 'Career stage',
    dtPrep: 'Recommended prep',
    dtFields: 'Research fields',
    dtGeography: 'Eligibility & location',
    dtGeographyFallback: 'See official funder guidelines for host and residency rules.',
    dtEligibility: 'Eligibility & restrictions',
    dtSupport: 'Funding & support',
    dtTimeNote: 'Dates & schedule notes',
    dtNext: 'Next step',
    newTabSr: ' (opens in new tab)',
    shareButton: 'Copy share link',
    addToCalendar: 'Add to calendar',
    reportCorrection: 'Report a correction',
    exportSaved: n => 'Export saved to calendar (.ics) · ' + n + (n === 1 ? ' date' : ' dates'),
    exportSavedNote: 'Confirmed opening and closing dates still ahead only, with a reminder a week before each deadline.',
    detailLink: 'Full grant page →',
    guideLink: 'Application guide →',
    sourceNotePrefix: 'Source note: ',
    verifiedRow: date => 'Verified: ' + date + ' · Official notice takes precedence',
    groupNatural: 'Natural Sciences & Engineering',
    groupSocial: 'Social Sciences & Humanities',
    groupBoth: 'Interdisciplinary (All Sciences & Humanities)',
    groupHmt: 'Hong Kong, Macao & Taiwan',
    groupChina: 'China (Open to International)',
    groupInternational: 'International & Multinational',
    layoutTimeline: 'Timeline',
    layoutList: 'List',
    layoutCards: 'Cards',
    scopeDefault: 'Default filters',
    scopeTemp: 'Custom filters',
    scopeOtherRegions: 'Other destinations',
    scopeAllRegions: 'All international & curated calls',
    openNav: 'Open menu',
    closeNav: 'Close menu',
    navMenuAria: 'Navigation menu',
    collapseRelated: 'Collapse destination groups',
    expandRelated: 'Expand destination groups',
    lastUpdatePrefix: 'Updated: ',
    tzSuffix: ' (CST)',
    updateStatusPrefix: 'Weekly official check, human-reviewed · ',
    lastCheckedPrefix: 'Last checked ',
    noRoutineCheck: 'No routine check recorded yet',
    updateUnavailable: 'Update log temporarily unavailable',
    updateReadError: 'Unable to load update history right now.',
    noUpdateLog: 'No update entries yet',
    runInit: 'Initial catalogue',
    runCorrection: 'Manual correction',
    runRoutine: 'Source check',
    runAdditions: 'New listings',
    runInitTitle: 'First data release',
    runRoutineTitle: (c, n) => c + '/' + n + ' sources checked',
    runAdded: n => n + ' added',
    runUpdated: n => n + ' updated',
    runNoChange: 'No changes',
    filterDiscipline: ['Discipline', 'All disciplines'],
    filterLevel: ['Scope', 'All scopes'],
    filterCategory: ['Type', 'All types'],
    filterAudience: ['Career stage', 'All stages'],
    filterStatus: ['Status', 'All statuses'],
    dateKindOpening: 'Opens',
    dateKindClosing: 'Closes',
    prefSelectAtLeastOne: 'Select at least one destination group.',
    prefLoading: 'Loading opportunities…',
    prefMatches: n => n + (n === 1 ? ' opportunity matches' : ' opportunities match') + ' your current filters.',
    prefNoMatches: 'No matching opportunities right now — try broadening your filters.',
  },
};

function t(key, ...args) {
  const table = I18N_STRINGS[SITE_LANG] || I18N_STRINGS.zh;
  const val = Object.hasOwn(table, key) ? table[key] : I18N_STRINGS.zh[key];
  return typeof val === 'function' ? val(...args) : val;
}

function labelPhase(phase, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.phase[phase] || phase;
  return (typeof PHASE !== 'undefined' && PHASE[phase]) || phase;
}

function labelStatus(status, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.status[status] || status;
  return { open: '开放中', upcoming: '待开放', verify: '待核实', closed: '已截止' }[status] || status;
}

function labelDiscipline(code, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.discipline[code] || code;
  return { natural: '自然科学', social: '社会科学（含人文）' }[code] || code;
}

function labelCategory(cat, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.category[cat] || cat;
  return cat;
}

function labelAudience(aud, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.audience[aud] || aud;
  return aud;
}

function labelLevel(lvl, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.level[lvl] || lvl;
  return { national: '全国性', hmt: '港澳台', province: '省级 / 直辖市', city: '市级', joint: '跨地区联合', overseas: '境外' }[lvl] || lvl;
}

function labelCountry(c, lang = SITE_LANG) {
  if (lang === 'en') return EN_LABELS.country[c] || c;
  return c;
}

function labelScope(d, lang = SITE_LANG) {
  if (lang !== 'en') return typeof scopeLabel === 'function' ? scopeLabel(d) : '';
  const area = d.jurisdiction || {};
  if (d.scope === 'national') return 'China · National';
  if (d.scope === 'hmt') return area.province ? (EN_LABELS.country[area.province] || area.province) : 'HK, Macao & Taiwan';
  if (d.scope === 'overseas') {
    if (!area.country || area.country === '多国') return 'International · Global';
    return EN_LABELS.country[area.country] || area.country;
  }
  return 'China · Regional';
}

// Destination grouping for the English interactive directory (6 clean destinations).
const EN_DEST_TABS = ['uk', 'germany', 'europe', 'singapore', 'north-america', 'apac-global'];
const EN_DEST_LABELS = {
  '': 'All Destinations',
  uk: 'United Kingdom',
  germany: 'Germany',
  europe: 'Europe & EU',
  singapore: 'Singapore',
  'north-america': 'North America',
  'apac-global': 'Asia-Pacific & Global',
};

function enDestKey(d) {
  if (d.scope === 'hmt') return 'apac-global';
  if (['美国', '加拿大'].includes(d.jurisdiction?.country)) return 'north-america';
  const tab = typeof countryTab === 'function' ? countryTab(d) : '其他';
  if (tab === '英国') return 'uk';
  if (tab === '德国') return 'germany';
  if (tab === '欧洲') return 'europe';
  if (tab === '新加坡') return 'singapore';
  return 'apac-global';
}

function enDestGroup(d) {
  return enDestKey(d);
}

function localizeRecord(d, dict, lang = SITE_LANG) {
  if (lang === 'zh' || !dict || !dict[d.id]) return d;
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
