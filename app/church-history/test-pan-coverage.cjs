'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { missingMovingCards } = require('./pan-coverage.cjs');

const anchors = [
  { key: 'a', year: 1910 },
  { key: 'b', year: 1925 },
  { key: 'c', year: 1980 },
];
const frame = (start, shown) => ({ domain: [start, start + 20], shown, label: `${start}-${start + 20}` });

test('blank moving frames fail while their domain holds a card start', () => {
  const blank = [frame(1905, []), frame(1906, [])];
  assert.deepEqual(missingMovingCards(blank, anchors), ['1905-1925: a (1910)', '1906-1926: a (1910)']);
});

test('populated motion passes', () => {
  assert.deepEqual(missingMovingCards([frame(1905, ['a']), frame(1908, ['a', 'b'])], anchors), []);
});

test('a true calendar gap may be blank', () => {
  assert.deepEqual(missingMovingCards([frame(1940, []), frame(1950, [])], anchors), []);
});

test('cards near the domain edges are not required', () => {
  assert.deepEqual(missingMovingCards([frame(1909, ['b']), frame(1891, [])], anchors), []);
});
