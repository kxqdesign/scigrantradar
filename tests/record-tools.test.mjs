import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// The same three files the page and the build load, in the same order.
const context = vm.createContext({});
vm.runInContext(['i18n.js', 'geography.js', 'schedule.js', 'record-links.js'].map(f => fs.readFileSync('site/' + f, 'utf8')).join('\n')
  + '\nglobalThis.api={withSchedule,programmeKey,seriesKey,icsEvents,icsCalendar,reportUrl,NEW_PROGRAMME_URL,runSummary};', context);
const { withSchedule, programmeKey, seriesKey, icsEvents, icsCalendar, reportUrl, NEW_PROGRAMME_URL, runSummary } = context.api;

const TODAY = '2026-12-04';
const record = d => withSchedule({
  name: '示例基金 · 2027', org: '示例机构', category: '科研基金', region: '国内', scope: 'national', jurisdiction: {}, dateLabel: '见通知',
  support: '每项 30 万元; 两年', sources: [{ label: '通知', url: 'https://example.org/notice' }], ...d,
}, TODAY);

test('rounds are linked by ID without the year, or by an explicit series', () => {
  assert.equal(programmeKey('hfsp-postdoctoral-2027'), programmeKey('hfsp-postdoctoral-2028'));
  assert.equal(seriesKey({ id: 'hfsp-postdoctoral-2028' }), 'hfsp-postdoctoral');
  assert.notEqual(seriesKey({ id: 'gerda-henkel-2026-11' }), seriesKey({ id: 'gerda-henkel-2027-05' }));
  assert.equal(seriesKey({ id: 'gerda-henkel-2026-11', series: 'gerda-henkel' }), seriesKey({ id: 'gerda-henkel-2027-05', series: 'gerda-henkel' }));
});

test('a calendar file carries only confirmed dates still ahead', () => {
  const both = icsEvents(record({ id: 'x-2027', status: 'upcoming', opensOn: '2027-01-15', deadline: '2027-03-11' }), TODAY, 'zh');
  assert.equal(both.map(e => e.kind + ' ' + e.date).join(), 'opening 2027-01-15,closing 2027-03-11');
  assert.equal(both[1].uid, 'x-2027-close@scigrantradar.com');
  assert.match(both[1].summary, /^\[截止\] 示例基金/);
  assert.equal(both[1].url, 'https://scigrantradar.com/grant/x-2027/');

  const opened = icsEvents(record({ id: 'y-2027', status: 'open', opensOn: '2026-11-01', deadline: '2026-12-20' }), TODAY, 'zh');
  assert.equal(opened.map(e => e.kind).join(), 'closing', 'an opening date already past is left out');
  assert.equal(icsEvents(record({ id: 'z-2026', status: 'closed', deadline: '2026-03-20' }), TODAY, 'zh').length, 0, 'a past round is never exported as a date to expect');
  assert.equal(icsEvents(record({ id: 'v-2027', status: 'verify' }), TODAY, 'zh').length, 0);

  const en = icsEvents(record({ id: 'x-2027', status: 'upcoming', deadline: '2027-03-11', region: '国际', scope: 'overseas', jurisdiction: { country: '英国' } }), TODAY, 'en');
  assert.equal(en[0].uid, 'x-2027-close-en@scigrantradar.com');
  assert.equal(en[0].url, 'https://scigrantradar.com/en/grant/x-2027/');
  assert.match(en[0].summary, /^\[Deadline\] /);
});

test('the calendar text is valid iCalendar, with a reminder only when asked', () => {
  const events = icsEvents(record({ id: 'x-2027', status: 'upcoming', opensOn: '2027-01-15', deadline: '2027-03-31' }), TODAY, 'zh');
  const options = { lang: 'zh', stamp: '20261204T000000Z', name: '示例', desc: '说明' };
  const plain = icsCalendar(events, options), reminded = icsCalendar(events, { ...options, remind: true });
  assert.ok(plain.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(plain.endsWith('END:VCALENDAR\r\n'));
  assert.equal(plain.split('BEGIN:VEVENT').length - 1, 2);
  assert.match(plain, /DTSTART;VALUE=DATE:20270331\r\nDTEND;VALUE=DATE:20270401\r\n/, 'an all-day event ends on the next calendar day');
  assert.match(plain, /DESCRIPTION:[^\r]*每项 30 万元\\; 两年/, 'separators inside text are escaped');
  assert.doesNotMatch(plain, /VALARM/);
  assert.equal(reminded.split('BEGIN:VALARM').length - 1, 1, 'one reminder, on the deadline only');
  assert.match(reminded, /TRIGGER:-P6DT15H/);
});

test('the correction link opens the issue form with the record filled in and nothing else', () => {
  const d = record({ id: 'nsfc-annual', name: '国家自然科学基金 · 面上与重点等' });
  const url = new URL(reportUrl(d, 'zh'));
  assert.equal(url.origin + url.pathname, 'https://github.com/kxqdesign/scigrantradar/issues/new');
  assert.deepEqual([...url.searchParams.keys()].sort(), ['page', 'record', 'template', 'title']);
  assert.equal(url.searchParams.get('template'), 'correction.yml');
  assert.equal(url.searchParams.get('record'), 'nsfc-annual');
  assert.equal(url.searchParams.get('title'), '[更正] 国家自然科学基金 · 面上与重点等');
  assert.equal(url.searchParams.get('page'), 'https://scigrantradar.com/grant/nsfc-annual/');
  assert.equal(new URL(reportUrl(d, 'en')).searchParams.get('page'), 'https://scigrantradar.com/en/grant/nsfc-annual/');
  assert.equal(new URL(NEW_PROGRAMME_URL).searchParams.get('template'), 'new-programme.yml');
  for (const file of ['correction.yml', 'new-programme.yml']) assert.ok(fs.existsSync('.github/ISSUE_TEMPLATE/' + file), file);
  const form = fs.readFileSync('.github/ISSUE_TEMPLATE/correction.yml', 'utf8');
  for (const id of ['record', 'page']) assert.match(form, new RegExp('id: ' + id + '\\b'), 'the form has the field the link fills in: ' + id);
});
