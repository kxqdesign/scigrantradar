import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  STAGES,
  STAGE_LABELS,
  TARGET_SCOPES,
  parseProfileInput,
  extractProfileFromText,
  fetchOrcidProfile,
  searchOpenAlexAuthors,
  profileFromOpenAlexAuthor,
  computeSchedule,
  matchOpportunities,
} from '../site/matcher-logic.js';

const TODAY = '2026-12-20';

// --- 1. Exports & Input Classifier ---

test('exports expected stage constants and bilingual labels', () => {
  assert.deepEqual(STAGES, ['masters', 'phd_student', 'phd_final', 'postdoc', 'early_career', 'faculty']);
  assert.deepEqual(TARGET_SCOPES, ['global', 'overseas', 'domestic']);
  for (const s of STAGES) {
    assert.ok(STAGE_LABELS.zh[s]);
    assert.ok(STAGE_LABELS.en[s]);
  }
});

test('parseProfileInput classifies ORCID URLs, bare IDs, and malformed ORCIDs', () => {
  assert.equal(parseProfileInput('').kind, 'empty');
  assert.equal(parseProfileInput('   \n ').kind, 'empty');

  // Official example ORCID with valid ISO 7064 Mod 11-2 checksum
  const bare = parseProfileInput('0000-0002-1825-0097');
  assert.equal(bare.kind, 'orcid');
  assert.equal(bare.orcidId, '0000-0002-1825-0097');
  assert.equal(bare.valid, true);
  assert.equal(bare.validChecksum, true);

  // URL with lowercase x and trailing path
  const withX = parseProfileInput('https://orcid.org/0000-0002-1694-233x/print?lang=en');
  assert.equal(withX.kind, 'orcid');
  assert.equal(withX.orcidId, '0000-0002-1694-233X');
  assert.equal(withX.valid, true);
  assert.equal(withX.validChecksum, true);

  // Compact 16-digit URL & bare compact 16-digit ORCID
  const compact = parseProfileInput('orcid.org/0000000218250097');
  assert.equal(compact.kind, 'orcid');
  assert.equal(compact.orcidId, '0000-0002-1825-0097');
  assert.equal(compact.valid, true);

  const bareCompact = parseProfileInput('0000000218250097');
  assert.equal(bareCompact.kind, 'orcid');
  assert.equal(bareCompact.orcidId, '0000-0002-1825-0097');
  assert.equal(bareCompact.valid, true);
  assert.equal(bareCompact.validChecksum, true);

  // Valid format but invalid checksum
  const badCheck = parseProfileInput('0000-0002-1825-0090');
  assert.equal(badCheck.kind, 'orcid');
  assert.equal(badCheck.valid, true);
  assert.equal(badCheck.validChecksum, false);

  // Malformed ORCID URLs / partial IDs
  for (const malformed of ['https://orcid.org/1234', 'orcid.org/not-valid', '0000-0002-1825-00']) {
    const res = parseProfileInput(malformed);
    assert.equal(res.kind, 'orcid', malformed);
    assert.equal(res.orcidId, null, malformed);
    assert.equal(res.valid, false, malformed);
    assert.equal(res.error, 'invalid_orcid', malformed);
    assert.ok(res.fallbackHint.zh && res.fallbackHint.en);
  }
});

test('parseProfileInput classifies Google Scholar URLs with structured fallback hint', () => {
  const gs = parseProfileInput('https://scholar.google.com/citations?user=JicYPdAAAAAJ&hl=en');
  assert.equal(gs.kind, 'scholar');
  assert.equal(gs.scholarId, 'JicYPdAAAAAJ');
  assert.equal(gs.canAutoFetch, false);
  assert.ok(gs.fallbackHint.zh.includes('OpenAlex'));
  assert.ok(gs.fallbackHint.en.includes('OpenAlex'));

  const gsUk = parseProfileInput('scholar.google.co.uk/citations?hl=en&user=XYZ_99');
  assert.equal(gsUk.kind, 'scholar');
  assert.equal(gsUk.scholarId, 'XYZ_99');

  const gsNoUser = parseProfileInput('https://scholar.google.com/scholar?q=machine+learning');
  assert.equal(gsNoUser.kind, 'scholar');
  assert.equal(gsNoUser.scholarId, null);
});

test('parseProfileInput classifies LinkedIn URLs and cleans candidate name guesses', () => {
  const li1 = parseProfileInput('https://www.linkedin.com/in/jane-doe-8b42a190/');
  assert.equal(li1.kind, 'linkedin');
  assert.equal(li1.nameGuess, 'Jane Doe');
  assert.equal(li1.canAutoFetch, false);
  assert.ok(li1.fallbackHint.en.includes('Jane Doe'));

  const li2 = parseProfileInput('linkedin.com/in/wei-zhang-phd-12345678?trk=public_profile');
  assert.equal(li2.kind, 'linkedin');
  assert.equal(li2.nameGuess, 'Wei Zhang');

  const li3 = parseProfileInput('https://cn.linkedin.com/in/dr-alice-chen-a1b2c3d4');
  assert.equal(li3.kind, 'linkedin');
  assert.equal(li3.nameGuess, 'Alice Chen');

  const liDigitsOnly = parseProfileInput('https://linkedin.com/in/12345678');
  assert.equal(liDigitsOnly.kind, 'linkedin');
  assert.equal(liDigitsOnly.nameGuess, '');
  assert.ok(liDigitsOnly.fallbackHint.zh && liDigitsOnly.fallbackHint.en);
});

test('parseProfileInput distinguishes author names from freeform bio snippets', () => {
  assert.equal(parseProfileInput('Fei-Fei Li').kind, 'name');
  assert.equal(parseProfileInput('Yann LeCun').kind, 'name');
  assert.equal(parseProfileInput('施一公').kind, 'name');

  assert.equal(parseProfileInput('2nd-year CS PhD student in Germany working on AI').kind, 'bio');
  assert.equal(parseProfileInput('在读博士生，人工智能方向').kind, 'bio');
  assert.equal(parseProfileInput('biology').kind, 'bio');
  assert.equal(parseProfileInput('Postdoc in molecular biology at ETH Zurich').kind, 'bio');
});

// --- 2. Local Text Profile Extractor ---

test('extractProfileFromText detects career stages, disciplines, keywords, and locations accurately', () => {
  const phdEarly = extractProfileFromText('2nd-year CS PhD student in Germany working on deep learning and NLP');
  assert.equal(phdEarly.stage, 'phd_student');
  assert.deepEqual(phdEarly.disciplines, ['natural']);
  assert.ok(phdEarly.keywords.includes('artificial intelligence'));
  assert.ok(phdEarly.keywords.includes('computer science'));
  assert.equal(phdEarly.currentCountry, 'DE');
  assert.equal(phdEarly.confidence, 'high');

  const phdFinal = extractProfileFromText('Final-year biology PhD student looking for postdoc fellowships in Europe');
  assert.equal(phdFinal.stage, 'phd_final');
  assert.deepEqual(phdFinal.disciplines, ['natural']);
  assert.ok(phdFinal.keywords.includes('biology'));
  assert.ok(phdFinal.targetRegions.includes('欧洲'));

  const phdFinalPresetEn = extractProfileFromText('Final-year biology PhD candidate preparing for international postdoctoral fellowships');
  assert.equal(phdFinalPresetEn.stage, 'phd_final');
  assert.ok(phdFinalPresetEn.keywords.includes('biology'));

  const phdFinalPresetZh = extractProfileFromText('应届生物学博士，研究分子生物学与计算生物，准备申请海外博士后奖学金');
  assert.equal(phdFinalPresetZh.stage, 'phd_final');
  assert.ok(phdFinalPresetZh.keywords.includes('biology'));
  assert.ok(phdFinalPresetZh.keywords.includes('bioinformatics'));

  const phdUs = extractProfileFromText('2nd-year CS PhD student in the US working on AI and machine learning');
  assert.equal(phdUs.stage, 'phd_student');
  assert.equal(phdUs.currentCountry, 'US');

  const phdEu = extractProfileFromText('2nd-year PhD student in molecular biology in Europe');
  assert.equal(phdEu.stage, 'phd_student');
  assert.equal(phdEu.currentCountry, 'EU');

  const phdFinalCompact = extractProfileFromText('3rd year PhD in China looking for postdoc');
  assert.equal(phdFinalCompact.stage, 'phd_final');
  assert.equal(phdFinalCompact.currentCountry, 'CN');

  const phdFinalZh = extractProfileFromText('南京大学应届博士，研究方向为量子计算与物理，打算申请海外博后');
  assert.equal(phdFinalZh.stage, 'phd_final');
  assert.equal(phdFinalZh.currentCountry, 'CN');
  assert.equal(phdFinalZh.currentProvince, '江苏');
  assert.ok(phdFinalZh.keywords.includes('quantum'));
  assert.ok(phdFinalZh.keywords.includes('physics'));

  const postdoc = extractProfileFromText('Postdoctoral researcher in neuroscience at University of Oxford');
  assert.equal(postdoc.stage, 'postdoc');
  assert.equal(postdoc.currentCountry, 'GB');
  assert.ok(postdoc.keywords.includes('neuroscience'));

  const ecr = extractProfileFromText('Assistant Professor of Economics and Public Policy');
  assert.equal(ecr.stage, 'early_career');
  assert.deepEqual(ecr.disciplines, ['social']);
  assert.ok(ecr.keywords.includes('economics'));
  assert.ok(ecr.keywords.includes('political science'));

  const faculty = extractProfileFromText('Associate Professor and Principal Investigator in history and humanities in Beijing');
  assert.equal(faculty.stage, 'faculty');
  assert.deepEqual(faculty.disciplines, ['social']);
  assert.equal(faculty.currentProvince, '北京');

  const masters = extractProfileFromText('在读硕士生，生态学与生物多样性保护方向');
  assert.equal(masters.stage, 'masters');
  assert.ok(masters.keywords.includes('ecology & conservation'));

  // Missing stage defaults cleanly with note
  const ambiguous = extractProfileFromText('Working on renewable energy and battery materials');
  assert.equal(ambiguous.stage, 'phd_student');
  assert.ok(ambiguous.notes.zh.length > 0 && ambiguous.notes.en.length > 0);
});

// --- 3. Live Profile Fetchers (ORCID + OpenAlex) ---

function makeMockFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    for (const [pattern, handler] of routes) {
      if (typeof pattern === 'string' ? url.includes(pattern) : pattern.test(url)) {
        return typeof handler === 'function' ? handler(url, init) : handler;
      }
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };
  fn.calls = calls;
  return fn;
}

const SAMPLE_ORCID_RECORD = {
  person: {
    name: { 'given-names': { value: 'Lin' }, 'family-name': { value: 'Wang' } },
    biography: { content: 'Doctoral researcher working on machine learning and robotics.' },
    keywords: { keyword: [{ content: 'Machine Learning' }, { content: 'Computer Vision' }] },
  },
  'activities-summary': {
    employments: { 'affiliation-group': [] },
    educations: {
      'affiliation-group': [
        {
          summaries: [
            {
              'education-summary': {
                'role-title': 'PhD Candidate in Computer Science',
                'department-name': 'Department of Informatics',
                organization: { name: 'Technical University of Munich', address: { country: 'DE', city: 'Munich' } },
                'start-date': { year: { value: '2025' } },
                'end-date': null,
              },
            },
          ],
        },
      ],
    },
    works: {
      group: [
        { 'work-summary': [{ title: { title: { value: 'Efficient Multimodal Foundation Models' } } }] },
      ],
    },
  },
};

const SAMPLE_OPENALEX_AUTHOR = {
  id: 'https://openalex.org/A5000000001',
  display_name: 'Lin Wang',
  orcid: 'https://orcid.org/0000-0002-1825-0097',
  works_count: 5,
  cited_by_count: 42,
  last_known_institutions: [{ display_name: 'Technical University of Munich', country_code: 'DE' }],
  topics: [
    { display_name: 'Deep Learning', domain: { display_name: 'Physical Sciences' }, field: { display_name: 'Computer Science' } },
    { display_name: 'Robotics', domain: { display_name: 'Physical Sciences' }, field: { display_name: 'Engineering' } },
  ],
  counts_by_year: [{ year: 2025, works_count: 2 }, { year: 2026, works_count: 3 }],
};

test('fetchOrcidProfile combines ORCID v3.0 and OpenAlex cleanly', async () => {
  const mockFetch = makeMockFetch([
    ['pub.orcid.org/v3.0/0000-0002-1825-0097/record', { ok: true, status: 200, json: async () => SAMPLE_ORCID_RECORD }],
    ['api.openalex.org/authors/https://orcid.org/0000-0002-1825-0097', { ok: true, status: 200, json: async () => SAMPLE_OPENALEX_AUTHOR }],
  ]);

  const profile = await fetchOrcidProfile('https://orcid.org/0000-0002-1825-0097', mockFetch, { today: TODAY });
  assert.equal(profile.source, 'orcid');
  assert.equal(profile.displayName, 'Lin Wang');
  assert.equal(profile.affiliation, 'Technical University of Munich');
  assert.equal(profile.currentCountry, 'DE');
  assert.equal(profile.orcid, '0000-0002-1825-0097');
  assert.equal(profile.openAlexId, 'https://openalex.org/A5000000001');
  assert.equal(profile.stage, 'phd_student');
  assert.deepEqual(profile.disciplines, ['natural']);
  assert.ok(profile.keywords.includes('artificial intelligence'));
  assert.ok(profile.keywords.includes('robotics'));
  assert.equal(profile.worksCount, 5);
  assert.equal(mockFetch.calls[0].init.headers.Accept, 'application/json');
});

test('fetchOrcidProfile detects final-year PhD when PhD started 3+ years ago', async () => {
  const seniorPhd = structuredClone(SAMPLE_ORCID_RECORD);
  seniorPhd['activities-summary'].educations['affiliation-group'][0].summaries[0]['education-summary']['start-date'].year.value = '2022';

  const mockFetch = makeMockFetch([
    ['pub.orcid.org', { ok: true, status: 200, json: async () => seniorPhd }],
    ['api.openalex.org', { ok: false, status: 404, json: async () => ({}) }],
  ]);

  const profile = await fetchOrcidProfile('0000-0002-1825-0097', mockFetch, { today: TODAY });
  assert.equal(profile.stage, 'phd_final');
  assert.ok(profile.notes.en.some(n => /OpenAlex/i.test(n)));
});

test('fetchOrcidProfile degrades gracefully if ORCID fails but OpenAlex succeeds', async () => {
  const mockFetch = makeMockFetch([
    ['pub.orcid.org', async () => { throw new TypeError('Failed to fetch (CORS)'); }],
    ['api.openalex.org', { ok: true, status: 200, json: async () => SAMPLE_OPENALEX_AUTHOR }],
  ]);

  const profile = await fetchOrcidProfile('0000-0002-1825-0097', mockFetch, { today: TODAY });
  assert.equal(profile.displayName, 'Lin Wang');
  assert.equal(profile.currentCountry, 'DE');
  assert.ok(profile.notes.en.some(n => /fell back to OpenAlex/i.test(n)));
  assert.ok(profile.notes.zh.some(n => /OpenAlex/.test(n)));
});

test('fetchOrcidProfile rejects malformed ORCID without network calls, and reports errors when both APIs fail', async () => {
  const mockFetch = makeMockFetch([]);
  await assert.rejects(
    () => fetchOrcidProfile('not-an-orcid', mockFetch),
    err => Boolean(err.code === 'INVALID_ORCID' && err.userMessage?.zh && err.userMessage?.en)
  );
  assert.equal(mockFetch.calls.length, 0);

  const notFoundFetch = makeMockFetch([
    ['pub.orcid.org', { ok: false, status: 404, json: async () => ({}) }],
    ['api.openalex.org', { ok: false, status: 404, json: async () => ({}) }],
  ]);
  await assert.rejects(
    () => fetchOrcidProfile('0000-0002-1825-0097', notFoundFetch),
    err => Boolean(err.code === 'NOT_FOUND' && err.userMessage?.zh && err.userMessage?.en)
  );

  const netErrFetch = makeMockFetch([
    ['pub.orcid.org', async () => { throw new Error('network down'); }],
    ['api.openalex.org', async () => { throw new Error('network down'); }],
  ]);
  await assert.rejects(
    () => fetchOrcidProfile('0000-0002-1825-0097', netErrFetch),
    err => Boolean(err.code === 'FETCH_FAILED' && err.userMessage?.zh && err.userMessage?.en)
  );
});

test('searchOpenAlexAuthors and profileFromOpenAlexAuthor return selectable candidates and valid profiles', async () => {
  const empty = await searchOpenAlexAuthors('   ', makeMockFetch([]));
  assert.deepEqual(empty, []);

  const mockFetch = makeMockFetch([
    ['api.openalex.org/authors?search=', { ok: true, status: 200, json: async () => ({ results: [SAMPLE_OPENALEX_AUTHOR] }) }],
  ]);
  const candidates = await searchOpenAlexAuthors('Lin Wang', mockFetch);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].displayName, 'Lin Wang');
  assert.equal(candidates[0].countryCode, 'DE');
  assert.equal(candidates[0].orcid, '0000-0002-1825-0097');
  assert.deepEqual(candidates[0].topics, ['Deep Learning', 'Robotics']);

  const profile = profileFromOpenAlexAuthor(candidates[0], { today: TODAY });
  assert.equal(profile.source, 'openalex');
  assert.equal(profile.displayName, 'Lin Wang');
  assert.equal(profile.currentCountry, 'DE');
  assert.deepEqual(profile.disciplines, ['natural']);
  assert.ok(STAGES.includes(profile.stage));
});

// --- 4. Schedule Logic & Recommendation Engine ---

const FIXTURE_RECORDS = [
  {
    id: 'google-phd-fellowship',
    name: 'Google PhD Fellowship',
    org: 'Google Research',
    category: '国际资助',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '多国' },
    audience: ['博士生'],
    disciplines: ['natural'],
    fields: 'Computer Science · Artificial Intelligence · Machine Learning',
    status: 'open',
    date: '2027-04-15',
    deadline: '2027-04-15',
    cycle: 'recurring',
    summary: 'Supports outstanding PhD students conducting research in computer science and AI.',
    eligibility: 'Enrolled full-time PhD students; requires university nomination.',
  },
  {
    id: 'expired-open-2026',
    name: 'Expired Open Call 2026',
    org: 'Test Foundation',
    category: '国际资助',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '多国' },
    audience: ['博士生'],
    disciplines: ['natural'],
    fields: 'All Disciplines · Computer Science',
    status: 'open',
    date: '2026-12-01',
    deadline: '2026-12-01',
    cycle: 'recurring',
    summary: 'Annual fellowship whose 2026 deadline already passed on Dec 1.',
    eligibility: 'Open to PhD students.',
  },
  {
    id: 'expired-irregular-2026',
    name: 'One-Off 2026 Special Call',
    org: 'Test Agency',
    category: '科研基金',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '多国' },
    audience: ['博士生'],
    disciplines: ['natural'],
    fields: 'Artificial Intelligence',
    status: 'open',
    date: '2026-11-30',
    deadline: '2026-11-30',
    cycle: 'irregular',
    summary: 'One-off call that already closed.',
    eligibility: 'PhD students.',
  },
  {
    id: 'postdoc-embo-like',
    name: 'EMBO Postdoctoral Fellowships',
    org: 'EMBO',
    category: '博士后',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '欧洲' },
    audience: ['博士生', '博士后', '青年研究者'],
    disciplines: ['natural'],
    fields: 'Life Sciences · Molecular Biology · All Disciplines',
    status: 'open',
    date: '2027-01-22',
    deadline: '2027-01-22',
    cycle: 'recurring',
    summary: 'Postdoctoral research fellowships in Europe.',
    eligibility: 'Must hold a PhD before start; mobility rule applies.',
  },
  {
    id: 'graduating-phd-postdoc',
    name: 'Global Postdoc Transition Fellowship',
    org: 'Global Academy',
    category: '博士后',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '欧洲' },
    audience: ['应届博士', '博士后'],
    disciplines: ['natural'],
    fields: 'Computer Science · AI · All Disciplines',
    status: 'upcoming',
    opensOn: '2027-01-10',
    date: '2027-01-10',
    deadline: '2027-03-15',
    cycle: 'recurring',
    summary: 'Supports graduating PhDs transitioning into postdoctoral fellowships.',
    eligibility: 'Graduating PhDs and recent postdocs.',
  },
  {
    id: 'upcoming-already-opened',
    name: 'Rolling Newly Opened Doctoral Grant',
    org: 'DAAD',
    category: '国际资助',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '德国' },
    audience: ['博士生'],
    disciplines: ['natural', 'social'],
    fields: 'All Disciplines',
    status: 'upcoming',
    opensOn: '2026-12-15',
    date: '2026-12-15',
    deadline: '2027-02-01',
    cycle: 'recurring',
    summary: 'Doctoral research grant in Germany.',
    eligibility: 'Open to PhD students.',
  },
  {
    id: 'domestic-jiangsu-phd',
    name: '江苏省博士创新资助计划',
    org: '江苏省科技厅',
    category: '科研基金',
    region: '国内',
    scope: 'province',
    jurisdiction: { province: '江苏' },
    eligibleAreas: [{ province: '江苏' }],
    audience: ['博士生'],
    disciplines: ['natural'],
    fields: '自然科学各领域 · 人工智能',
    status: 'open',
    date: '2027-02-28',
    deadline: '2027-02-28',
    cycle: 'recurring',
    summary: '资助江苏省高校在读博士生开展基础研究。',
    eligibility: '限江苏省内依托单位在读博士生。',
  },
  {
    id: 'social-humanities-fellowship',
    name: 'Humanities & Social Sciences Doctoral Fellowship',
    org: 'Social Research Council',
    category: '国际资助',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '英国' },
    audience: ['博士生'],
    disciplines: ['social'],
    fields: 'History · Sociology · Political Science',
    status: 'open',
    date: '2027-03-01',
    deadline: '2027-03-01',
    cycle: 'recurring',
    summary: 'Fellowship for humanities and social sciences PhD researchers.',
    eligibility: 'Enrolled PhD students in social sciences.',
  },
];

test('computeSchedule moves expired open calls to closed and opened upcoming calls to open', () => {
  const expired = computeSchedule(FIXTURE_RECORDS[1], TODAY);
  assert.equal(expired.status, 'closed');
  assert.equal(expired.phase, 'closed');

  const opened = computeSchedule(FIXTURE_RECORDS[5], TODAY);
  assert.equal(opened.status, 'open');
  assert.equal(opened.phase, 'open');
});

test('matchOpportunities enforces schedule status, stage distinction, scope filtering, and bilingual output', () => {
  const phdProfile = {
    source: 'bio',
    stage: 'phd_student',
    disciplines: ['natural'],
    keywords: ['artificial intelligence', 'computer science'],
    currentCountry: 'DE',
    currentProvince: '',
    targetScope: 'global',
    targetRegions: [],
  };

  const resEn = matchOpportunities(phdProfile, FIXTURE_RECORDS, { today: TODAY, lang: 'en' });

  // Open now must include google-phd-fellowship & upcoming-already-opened, NEVER expired-open-2026 or expired-irregular-2026
  const openIds = resEn.openNow.map(m => m.record.id);
  assert.ok(openIds.includes('google-phd-fellowship'));
  assert.ok(openIds.includes('upcoming-already-opened'));
  assert.ok(!openIds.includes('expired-open-2026'));
  assert.ok(!openIds.includes('expired-irregular-2026'));
  assert.ok(!openIds.includes('social-humanities-fellowship'));

  // Recurring expired call goes to planAhead, while irregular expired call is excluded completely
  const planIds = resEn.planAhead.map(m => m.record.id);
  assert.ok(planIds.includes('expired-open-2026'));
  const allIds = [...openIds, ...planIds, ...resEn.worthChecking.map(m => m.record.id)];
  assert.ok(!allIds.includes('expired-irregular-2026'));

  // Postdoc fellowship with 博士生 in audience is demoted to worthChecking for phd_student with a clear caveat
  assert.ok(!openIds.includes('postdoc-embo-like'));
  const postdocCheck = resEn.worthChecking.find(m => m.record.id === 'postdoc-embo-like');
  assert.ok(postdocCheck);
  assert.ok(postdocCheck.caveats.some(c => /final-year PhDs|Postdoc fellowship/i.test(c)));

  // Provincial China call is hidden in global mode for Germany-based researcher
  assert.ok(!allIds.includes('domestic-jiangsu-phd'));

  // No Chinese characters leaked in English reasons/caveats
  for (const item of [...resEn.openNow, ...resEn.planAhead, ...resEn.worthChecking]) {
    assert.ok(item.reasons.length > 0);
    for (const text of [...item.reasons, ...item.caveats]) {
      assert.doesNotMatch(text, /[\u4e00-\u9fff]/, `Chinese leaked into English text: ${text}`);
      assert.doesNotMatch(text, /undefined|null|NaN/);
    }
  }

  // Final-year PhD matches BOTH during-PhD AND graduating-PhD / postdoc fellowships strongly!
  const finalProfile = { ...phdProfile, stage: 'phd_final' };
  const finalRes = matchOpportunities(finalProfile, FIXTURE_RECORDS, { today: TODAY, lang: 'zh' });
  assert.ok(finalRes.openNow.some(m => m.record.id === 'google-phd-fellowship'));
  assert.ok(finalRes.openNow.some(m => m.record.id === 'postdoc-embo-like'));
  assert.ok(finalRes.planAhead.some(m => m.record.id === 'graduating-phd-postdoc'));

  // Chinese output uses Chinese reasons
  const topZh = finalRes.openNow[0];
  assert.ok(topZh.reasons.some(r => /[\u4e00-\u9fff]/.test(r)));

  // Target scope filtering works strictly
  const domesticOnly = matchOpportunities(
    { ...phdProfile, currentCountry: 'CN', currentProvince: '江苏', targetScope: 'domestic' },
    FIXTURE_RECORDS,
    { today: TODAY, lang: 'zh' }
  );
  assert.deepEqual(domesticOnly.openNow.map(m => m.record.id), ['domestic-jiangsu-phd']);

  const overseasOnly = matchOpportunities(
    { ...phdProfile, currentCountry: 'CN', currentProvince: '江苏', targetScope: 'overseas' },
    FIXTURE_RECORDS,
    { today: TODAY, lang: 'zh' }
  );
  assert.ok(overseasOnly.openNow.every(m => m.record.scope === 'overseas'));
});

// --- 5. Full Real Dataset Integration Test ---

test('matchOpportunities runs cleanly on the full site/data/opportunities.json across all stages & locales', () => {
  const records = JSON.parse(fs.readFileSync('site/data/opportunities.json', 'utf8'));
  const i18nMap = JSON.parse(fs.readFileSync('site/data/i18n/en.json', 'utf8'));

  for (const stage of STAGES) {
    const profile = {
      source: 'manual',
      stage,
      disciplines: ['natural', 'social'],
      keywords: [],
      currentCountry: '',
      currentProvince: '',
      targetScope: 'global',
      targetRegions: [],
    };
    for (const lang of ['zh', 'en']) {
      const res = matchOpportunities(profile, records, { today: TODAY, lang, limit: Infinity, i18nMap });
      assert.ok(res.totalMatched > 0, `Expected matches for ${stage} (${lang})`);
      // Every item in openNow MUST have effective status === 'open' and no expired closing date
      for (const item of res.openNow) {
        assert.equal(item.record.status, 'open', `${item.record.id} in openNow must be open`);
        if (item.record.closing) {
          assert.ok(item.record.closing >= TODAY, `${item.record.id} closing ${item.record.closing} < ${TODAY}`);
        }
        assert.ok(item.score >= 0 && item.score <= 100);
      }
      // In English mode, check ALL buckets (openNow, planAhead, worthChecking) for zero Chinese leaks
      if (lang === 'en') {
        for (const item of [...res.openNow, ...res.planAhead, ...res.worthChecking]) {
          for (const t of [...item.reasons, ...item.caveats]) {
            assert.doesNotMatch(t, /[\u4e00-\u9fff]/, `Chinese leaked in en output for ${item.record.id}: ${t}`);
          }
        }
      }
      // Scores within each bucket are strictly sorted descending
      for (const bucket of ['openNow', 'planAhead', 'worthChecking']) {
        for (let i = 1; i < res[bucket].length; i++) {
          assert.ok(res[bucket][i - 1].score >= res[bucket][i].score, `${bucket} not sorted for ${stage}`);
        }
      }
    }
  }

  // Spot-check realistic PhD, Final-year PhD, Postdoc, Humanities, and ORCID personas for crisp Top-10 curation
  const csPhdUs = matchOpportunities(
    extractProfileFromText('2nd-year CS PhD student in the US working on AI and machine learning'),
    records,
    { today: TODAY, lang: 'en', i18nMap }
  );
  assert.equal(csPhdUs.topLimit, 10);
  assert.ok(csPhdUs.topMatches.length > 0 && csPhdUs.topMatches.length <= 10);
  assert.ok(csPhdUs.totalEligible > 10);
  assert.equal(csPhdUs.totalEligible, csPhdUs.totalMatched);
  assert.equal(csPhdUs.topCounts.all, csPhdUs.topMatches.length);
  assert.equal(
    csPhdUs.topCounts.openNow + csPhdUs.topCounts.planAhead + csPhdUs.topCounts.worthChecking,
    csPhdUs.topCounts.all
  );
  const csUsTopIds = csPhdUs.topMatches.map(m => m.record.id);
  assert.equal(csUsTopIds[0], 'doe-csgf-2027');
  assert.ok(csUsTopIds.includes('google-phd-fellowship-2026'));
  assert.ok(csUsTopIds.includes('nvidia-graduate-fellowship-2027'));
  assert.ok(csUsTopIds.includes('apple-scholars-aiml-phd'));
  assert.ok(!csUsTopIds.includes('rufford'));
  assert.ok(!csUsTopIds.includes('sg-nqss-phd'));
  assert.ok(!csUsTopIds.includes('mellon-acls-dissertation-innovation-2027'));
  assert.ok(csPhdUs.topMatches.every(m => m.record.scope !== 'province' && m.record.scope !== 'city'));

  const bioPhdEu = matchOpportunities(
    extractProfileFromText('2nd-year PhD student in molecular biology in Europe'),
    records,
    { today: TODAY, lang: 'en', i18nMap }
  );
  assert.ok(bioPhdEu.topMatches.length <= 10);
  assert.equal(bioPhdEu.topMatches[0]?.record.id, 'bif-phd-fellowships-2027-02');
  const bioTopIds = bioPhdEu.topMatches.map(m => m.record.id);
  assert.ok(bioTopIds.includes('embo-scientific-exchange-grants'));
  assert.ok(bioTopIds.includes('embl-international-phd-2027-summer'));
  assert.ok(!bioTopIds.includes('rufford'), 'Conservation grant should not crowd Molecular Biology PhD Top 10');
  assert.ok(!bioTopIds.includes('google-phd-fellowship-2026'), 'CS/AI fellowship should not appear in Biology PhD Top 10');

  const finalBio = matchOpportunities(
    extractProfileFromText('Final-year biology PhD candidate preparing for international postdoctoral fellowships'),
    records,
    { today: TODAY, lang: 'en', i18nMap }
  );
  assert.equal(finalBio.topMatches.length, 10);
  const finalBioIds = finalBio.topMatches.map(m => m.record.id);
  assert.ok(finalBioIds.includes('embo-postdoctoral-2027'));
  assert.ok(finalBioIds.includes('embl-eipod-linc-2027'));
  assert.ok(finalBioIds.includes('hfsp-postdoctoral-2028'));
  assert.ok(finalBio.topCounts.openNow >= 4, 'Final-year Bio PhD should surface open postdoc fellowships prominently');

  const postdocNeuro = matchOpportunities(
    extractProfileFromText('Postdoctoral researcher in neuroscience at University of Oxford'),
    records,
    { today: TODAY, lang: 'en', i18nMap }
  );
  assert.equal(postdocNeuro.topMatches.length, 10);
  const neuroTopIds = postdocNeuro.topMatches.map(m => m.record.id);
  assert.ok(neuroTopIds.includes('embl-eipod-linc-2027'));
  assert.ok(neuroTopIds.includes('wellcome-early-career-awards'));
  assert.ok(neuroTopIds.includes('embo-postdoctoral-2027'));
  // Open and upcoming calls should dominate Top 10 over closed cycles for active postdoc opportunities
  const activeCount = postdocNeuro.topMatches.filter(m => m.record.status === 'open' || m.record.status === 'upcoming').length;
  assert.ok(activeCount >= 8, `Expected >= 8 open/upcoming in Neuro Postdoc Top 10, got ${activeCount}`);

  const humPhdUs = matchOpportunities(
    extractProfileFromText('PhD student in history and humanities in the US'),
    records,
    { today: TODAY, lang: 'en', i18nMap }
  );
  assert.ok(humPhdUs.topMatches.length <= 10);
  assert.ok(humPhdUs.topMatches.slice(0, 3).some(m => m.record.id === 'mellon-acls-dissertation-innovation-2027'));
  assert.ok(!humPhdUs.topMatches.some(m => m.record.id === 'nsf-grfp-2026'), 'STEM-only NSF GRFP should not appear in Humanities Top 10');
});

test('matchOpportunities topLimit capping, deduplication, topCounts, ORCID integration, and EN zero-CJK guarantees', async () => {
  const records = JSON.parse(fs.readFileSync('site/data/opportunities.json', 'utf8'));
  const i18nMap = JSON.parse(fs.readFileSync('site/data/i18n/en.json', 'utf8'));

  // Build ORCID profile via fetchOrcidProfile (with AI + CV + Robotics signals in Germany)
  const mockFetch = makeMockFetch([
    ['pub.orcid.org/v3.0/0000-0002-1825-0097/record', { ok: true, status: 200, json: async () => SAMPLE_ORCID_RECORD }],
    ['api.openalex.org/authors/https://orcid.org/0000-0002-1825-0097', { ok: true, status: 200, json: async () => SAMPLE_OPENALEX_AUTHOR }],
  ]);
  const orcidProfile = await fetchOrcidProfile('0000-0002-1825-0097', mockFetch, { today: TODAY });

  // Default topLimit is 10
  const defaultRes = matchOpportunities(orcidProfile, records, { today: TODAY, lang: 'en', i18nMap });
  assert.equal(defaultRes.topMatches.length, 10);
  assert.equal(defaultRes.topCounts.all, 10);
  assert.ok(defaultRes.totalEligible > 10);
  assert.deepEqual(defaultRes.topMatches.map(m => m.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const orcidTopIds = defaultRes.topMatches.map(m => m.record.id);
  assert.equal(new Set(orcidTopIds).size, orcidTopIds.length, 'topMatches must be deduplicated');
  assert.ok(orcidTopIds.includes('nvidia-graduate-fellowship-2027'));
  assert.ok(orcidTopIds.includes('apple-scholars-aiml-phd'));
  assert.ok(orcidTopIds.includes('google-phd-fellowship-2026'));
  assert.ok(!orcidTopIds.includes('sg-nqss-phd'), 'Quantum scholarship ("Autonomous University") must not falsely match Robotics');
  assert.ok(!orcidTopIds.includes('bif-phd-fellowships-2027-02'), 'Biomedical fellowship must not appear in AI/Robotics ORCID Top 10');

  // Custom topLimit (5, 0, Infinity)
  const top5 = matchOpportunities(orcidProfile, records, { today: TODAY, lang: 'en', topLimit: 5, i18nMap });
  assert.equal(top5.topMatches.length, 5);
  assert.equal(top5.topCounts.all, 5);
  assert.equal(top5.totalEligible, defaultRes.totalEligible);
  assert.deepEqual(top5.topMatches.map(m => m.record.id), orcidTopIds.slice(0, 5));

  const top0 = matchOpportunities(orcidProfile, records, { today: TODAY, lang: 'en', topLimit: 0, i18nMap });
  assert.equal(top0.topMatches.length, 0);
  assert.deepEqual(top0.topCounts, { all: 0, openNow: 0, planAhead: 0, worthChecking: 0 });
  assert.equal(top0.totalEligible, defaultRes.totalEligible);

  const uncapped = matchOpportunities(orcidProfile, records, { today: TODAY, lang: 'en', topLimit: Infinity, i18nMap });
  assert.equal(uncapped.topMatches.length, uncapped.totalEligible);
  assert.equal(uncapped.topCounts.all, uncapped.totalEligible);
  assert.equal(uncapped.topCounts.openNow, uncapped.counts.openNow);
  assert.equal(uncapped.topCounts.planAhead, uncapped.counts.planAhead);
  assert.equal(uncapped.topCounts.worthChecking, uncapped.counts.worthChecking);

  // Deduplication when input array contains duplicate record IDs
  const duplicatedInput = [...FIXTURE_RECORDS, FIXTURE_RECORDS[0], FIXTURE_RECORDS[5]];
  const dedupRes = matchOpportunities(
    { stage: 'phd_student', disciplines: ['natural'], keywords: ['artificial intelligence'], currentCountry: 'DE', targetScope: 'global' },
    duplicatedInput,
    { today: TODAY, lang: 'en' }
  );
  const dedupIds = dedupRes.topMatches.map(m => m.record.id);
  assert.equal(new Set(dedupIds).size, dedupIds.length);

  // Empty input returns complete v2 shape
  const emptyRes = matchOpportunities(orcidProfile, [], { today: TODAY, lang: 'en' });
  assert.deepEqual(emptyRes.topMatches, []);
  assert.deepEqual(emptyRes.topCounts, { all: 0, openNow: 0, planAhead: 0, worthChecking: 0 });
  assert.equal(emptyRes.totalEligible, 0);
  assert.equal(emptyRes.totalMatched, 0);

  // Pre-localized EN records (as used by /en/match/ without i18nMap) + unknown Chinese country never leak CJK
  const localizedEn = records
    .filter(d => Object.hasOwn(i18nMap, d.id))
    .map(d => {
      const tr = i18nMap[d.id];
      const copy = { ...d };
      for (const k of ['name', 'org', 'fields', 'dateLabel', 'timeNote', 'summary', 'eligibility', 'support', 'prep', 'next', 'geographyNote', 'sourceNote']) {
        if (tr[k] !== undefined) copy[k] = tr[k];
      }
      return copy;
    });
  localizedEn.push({
    id: 'synthetic-unmapped-country',
    name: 'Nordic AI Doctoral Fellowship',
    org: 'Nordic Council',
    category: '国际资助',
    region: '国际',
    scope: 'overseas',
    jurisdiction: { country: '挪威' },
    audience: ['博士生'],
    disciplines: ['natural'],
    fields: 'Artificial Intelligence · Computer Science',
    status: 'open',
    date: '2027-05-01',
    deadline: '2027-05-01',
    cycle: 'recurring',
    summary: 'Open AI doctoral fellowship.',
    eligibility: 'Current PhD students.',
  });

  const enRes = matchOpportunities(orcidProfile, localizedEn, { today: TODAY, lang: 'en', topLimit: Infinity });
  assert.ok(enRes.topMatches.some(m => m.record.id === 'synthetic-unmapped-country'));
  for (const item of enRes.topMatches) {
    for (const text of [...item.reasons, ...item.caveats]) {
      assert.doesNotMatch(text, /[\u4e00-\u9fff]/, `Chinese leaked in EN output for ${item.record.id}: ${text}`);
      assert.doesNotMatch(text, /undefined|null|NaN/);
    }
  }
});
