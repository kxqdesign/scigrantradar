import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// cardToToggle decides whether a click inside the list opens or closes a card's details.
const app = fs.readFileSync('site/app.js', 'utf8');
const source = /function cardToToggle\(target,selectedText\)\{[\s\S]*?\n\}/.exec(app);
assert.ok(source, 'app.js no longer defines cardToToggle');
const cardToToggle = vm.runInNewContext('(' + source[0] + ')');

const CARD = { name: 'card' };
// A stand-in element that sits inside a card and inside the listed ancestors (by tag or class).
const inside = (...ancestors) => ({
  closest(selector) {
    if (selector === '.card') return CARD;
    return selector.split(',').some(part => ancestors.includes(part)) ? {} : null;
  },
});

test('clicking the overview of a card toggles it', () => {
  assert.equal(cardToToggle(inside(), ''), CARD, 'title, organisation, status, dates, blank space');
  assert.equal(cardToToggle(inside(), '   '), CARD, 'whitespace is not a selection');
});

test('controls with their own job are left alone', () => {
  for (const control of ['a', 'button', 'input', 'select', 'textarea', 'label']) {
    assert.equal(cardToToggle(inside(control), ''), null, control);
  }
});

test('the native details control is not toggled a second time', () => {
  assert.equal(cardToToggle(inside('summary'), ''), null);
});

test('reading or clicking inside the opened details does not close them', () => {
  assert.equal(cardToToggle(inside('.details-content'), ''), null);
});

test('dragging to select text, for example to copy a programme name, does not toggle', () => {
  assert.equal(cardToToggle(inside(), '国家自然科学基金'), null);
});

test('clicks outside any card, or on something that is not an element, do nothing', () => {
  assert.equal(cardToToggle({ closest: () => null }, ''), null);
  assert.equal(cardToToggle(null, ''), null);
  assert.equal(cardToToggle({}, ''), null);
});

test('the click handler uses it and the whole card shows a pointer', () => {
  assert.match(app, /cardToToggle\(e\.target,/);
  const css = fs.readFileSync('site/styles.css', 'utf8');
  assert.match(css, /\.card\{cursor:pointer\}\.card \.details-content\{cursor:auto\}/);
});
