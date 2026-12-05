import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({});
vm.runInContext(['schedule.js', 'record-links.js', 'timeline.js'].map(f => fs.readFileSync('site/' + f, 'utf8')).join('\n')
  + '\nglobalThis.api={withSchedule,programmeKey,leadMonths,leadShort,seriesName,rhythmItems,renderRhythm};', context);
const { withSchedule, programmeKey, leadMonths, leadShort, seriesName, rhythmItems, renderRhythm } = context.api;

const TODAY = '2026-12-04';
const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const at = d => withSchedule({ name: d.id, dateLabel: '存档', category: '科研基金', prep: '建议提前 2–3 个月', lead: '2-3 months', cycle: 'recurring', ...d }, TODAY);

test('rounds of one programme share a key', () => {
  assert.equal(programmeKey('hfsp-postdoctoral-2027'), 'hfsp-postdoctoral');
  assert.equal(programmeKey('hfsp-postdoctoral-2028'), 'hfsp-postdoctoral');
  assert.equal(programmeKey('csc-self-financed-2026-2027'), 'csc-self-financed');
  assert.equal(programmeKey('most-ai-major-special-2027-batch1'), 'most-ai-major-special-batch1');
  assert.equal(programmeKey('nsfc-annual'), 'nsfc-annual');
});

test('the preparation bar is sized from the lead field, never from the wording of the advice', () => {
  assert.equal(leadMonths('2-3 months'), 3);
  assert.equal(leadMonths('6-8 weeks'), 2);
  assert.equal(leadMonths('1-2 weeks'), 1);
  assert.equal(leadMonths('6+ months'), 6);
  assert.equal(leadMonths('1-3 days'), 1);
  assert.equal(leadMonths('1 week'), 1);
  assert.equal(leadMonths(undefined), 2, 'advice that names no span gets two months');
  assert.equal(leadMonths('建议提前 8–12 个月'), 2, 'a sentence is not a lead');
});

test('each programme appears once, preferring a confirmed round ahead over a past one', () => {
  const rows = [
    at({ id: 'x-2026', status: 'closed', deadline: '2026-03-20' }),
    at({ id: 'x-2027', status: 'upcoming', opensOn: '2027-01-15', deadline: '2027-03-11' }),
    at({ id: 'x-2028', status: 'upcoming', opensOn: '2028-01-15', deadline: '2028-03-11' }),
    at({ id: 'y-2025', status: 'closed', deadline: '2025-05-01' }),
    at({ id: 'y-2026', status: 'closed', deadline: '2026-05-10' }),
    at({ id: 'z', status: 'verify' }),
  ];
  const { items, undated } = rhythmItems(rows, TODAY);
  assert.equal(items.map(it => it.d.id).sort().join(), 'x-2027,y-2026');
  assert.equal(undated.map(d => d.id).join(), 'z');
  const x = items.find(it => it.d.id === 'x-2027'), y = items.find(it => it.d.id === 'y-2026');
  assert.equal(x.confirmed, true);
  assert.equal(x.month, 3);
  assert.equal(y.confirmed, false);
  assert.equal(y.month, 5);
});

test('a past round reads as history and never as next year\'s date', () => {
  const raw = renderRhythm([at({ id: 'p-2026', status: 'closed', opensOn: '2026-01-15', deadline: '2026-03-11' })], TODAY, 'zh');
  assert.match(plain(raw), /~1\/15 – 3\/11 开放/);
  assert.match(raw, /class="rhythm-date is-reference" title="参考 2026 轮/);
  assert.match(raw, /class="rhythm-dot is-reference"/);
  assert.doesNotMatch(raw, /2027/);
  const en = plain(renderRhythm([at({ id: 'p-2026', status: 'closed', deadline: '2026-03-11' })], TODAY, 'en'));
  assert.match(en, /~Mar 11 closed/);
});

test('months run from the current one, and a programme inside its lead time is flagged', () => {
  const rows = [
    at({ id: 'feb-2026', status: 'closed', deadline: '2026-02-20' }),
    at({ id: 'aug-2026', status: 'closed', deadline: '2026-08-20' }),
    at({ id: 'dec-2026', status: 'closed', deadline: '2026-12-01' }),
  ];
  const html = renderRhythm(rows, TODAY, 'zh');
  const order = [...html.matchAll(/id="rhythm-(\d+)"/g)].map(m => Number(m[1]));
  assert.deepEqual(order, [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const { items } = rhythmItems(rows, TODAY);
  const flag = id => items.find(it => it.d.id === id).prepare;
  assert.equal(flag('feb-2026'), true, 'February is two months off, inside a three-month lead');
  assert.equal(flag('aug-2026'), false);
  assert.equal(flag('dec-2026'), false, 'this month\'s date has already passed');
  assert.match(plain(html), /现在该准备的/);
});

test('names are escaped and link to the static detail page', () => {
  const html = renderRhythm([at({ id: 'a-2026', name: '<b>x</b>', status: 'closed', deadline: '2026-03-01' })], TODAY, 'en');
  assert.match(html, /href="\/en\/grant\/a-2026\/"/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
});

test('a row shows the lead in short form, and nothing where there is none', () => {
  assert.equal(leadShort('2-3 months', false), '提前 2–3 个月');
  assert.equal(leadShort('6+ months', false), '提前 6+ 个月');
  assert.equal(leadShort('1-3 days', false), '提前 1–3 天');
  assert.equal(leadShort(undefined, false), '');
  assert.equal(leadShort('6-8 weeks', true), '6–8 wk ahead');
  assert.equal(leadShort('3+ months', true), '3+ mo ahead');
  assert.equal(leadShort('1 week', true), '1 wk ahead');
});

test('programmes of one family in the same month fold into one row', () => {
  assert.equal(seriesName('国家公派 · 高级研究学者', false), '国家公派');
  assert.equal(seriesName('MSCA COFUND · 2027', true), 'MSCA');
  assert.equal(seriesName('Royal Society Research Grants', true), '');
  const rows = [
    at({ id: 'csc-a-2026', name: '国家公派 · 甲项目', status: 'closed', deadline: '2026-04-10' }),
    at({ id: 'csc-b-2026', name: '国家公派 · 乙项目', status: 'closed', deadline: '2026-04-30' }),
    at({ id: 'csc-c-2026', name: '国家公派 · 丙项目', status: 'closed', deadline: '2026-07-30' }),
  ];
  const html = renderRhythm(rows, TODAY, 'zh');
  assert.equal((html.match(/<details class="rhythm-series"/g) || []).length, 1);
  assert.match(plain(html), /国家公派 2 项 甲项目、乙项目 ~4\/10 – 4\/30/);
  assert.equal((html.match(/href="\/grant\//g) || []).length, 3, 'every programme still has its own link');
});

test('the prepare-only switch narrows the year, and type layers are drawn from the options', () => {
  const rows = [
    at({ id: 'feb-2026', status: 'closed', deadline: '2026-02-20' }),
    at({ id: 'aug-2026', status: 'closed', deadline: '2026-08-20' }),
  ];
  const layers = [{ value: '科研基金', label: '科研基金', type: 'fund', count: 2, on: true }];
  const all = renderRhythm(rows, TODAY, 'zh', { layers });
  assert.match(all, /data-rhythm-type="科研基金" data-type="fund" aria-pressed="true"/);
  assert.match(all, /class="rhythm-row is-prepare"/, 'inside its lead time: marked by the stronger bar, with no label');
  assert.doesNotMatch(all, /该准备了/);
  assert.match(all, /href="\/grant\/aug-2026\/"/);
  const only = renderRhythm(rows, TODAY, 'zh', { prepareOnly: true });
  assert.match(only, /data-rhythm-prepare checked/);
  assert.match(only, /href="\/grant\/feb-2026\/"/);
  assert.doesNotMatch(only, /href="\/grant\/aug-2026\/"/);
});

test('a row draws its preparation time up to the date on the twelve-month axis', () => {
  const html = renderRhythm([at({ id: 'jun-2026', status: 'closed', deadline: '2026-06-16' })], TODAY, 'zh');
  // June is six months after December; the 16th is half-way through; three months of lead is a quarter of the axis.
  assert.match(html, /class="rhythm-prep" data-type="fund" style="left:29\.17%;width:25\.00%"/);
  assert.match(html, /class="rhythm-dot is-reference" data-type="fund" style="left:54\.17%"/);
});

test('only programmes on a regular cycle are drawn; one-off and irregular calls are counted, not shown', () => {
  const rows = [
    at({ id: 'yearly-2026', status: 'closed', deadline: '2026-03-20' }),
    at({ id: 'special-2026', status: 'closed', deadline: '2026-03-25', cycle: 'once' }),
    at({ id: 'batch-2027', status: 'open', deadline: '2026-12-20', cycle: 'irregular' }),
    at({ id: 'unmarked-2026', status: 'closed', deadline: '2026-06-01', cycle: undefined }),
  ];
  const { items, skipped } = rhythmItems(rows, TODAY);
  assert.equal(items.map(it => it.d.id).join(), 'yearly-2026');
  assert.equal(skipped.map(d => d.id).join(), 'special-2026,batch-2027,unmarked-2026');
  const html = renderRhythm(rows, TODAY, 'zh');
  assert.doesNotMatch(html, /special-2026|batch-2027/);
  assert.match(plain(html), /另有 3 项单次或不定期举办的项目未纳入/);
});
