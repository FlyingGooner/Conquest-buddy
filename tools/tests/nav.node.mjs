// Node-tester (node:test) för nav.js – ren Bakåt-logik.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topLayer, layerDepth, closeTop } from '../../nav.js';

test('bakåt: bekräftelse överst, sedan arket, byggläget och markeringen', () => {
  assert.equal(topLayer({ sheet2: {}, sheet: {}, build: {}, sel: new Set([1]) }), 'sheet2');
  assert.equal(topLayer({ sheet: {}, build: {}, sel: new Set([1]) }), 'sheet');
  assert.equal(topLayer({ build: {}, sel: new Set() }), 'build');
  assert.equal(topLayer({ sel: new Set([1]) }), 'sel');
  assert.equal(topLayer({ sel: new Set() }), null);
});
test('bakåt: ett lager i taget, sedan inget mer', () => {
  const S = { sheet2: null, sheet: { kind: 'menu' }, build: { t: 'house' }, sel: new Set([3, 4]) };
  assert.equal(layerDepth(S), 3);
  assert.equal(closeTop(S), true); assert.equal(S.sheet, null);
  assert.equal(closeTop(S), true); assert.equal(S.build, null);
  assert.equal(closeTop(S), true); assert.equal(S.sel.size, 0);
  assert.equal(closeTop(S), false, 'dubbeltryck på Bakåt stänger inget mer');
  assert.equal(layerDepth(S), 0);
});
