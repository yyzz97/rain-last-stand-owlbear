import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLastStand, evaluateItems } from '../src/condition.js';

const initiative = (owner, hp) => ({ type: 'IMAGE', layer: 'CHARACTER', createdUserId: owner, metadata: {
  'com.initiative-tracker/data': { ownerId: owner },
  'com.obr-suite/bubbles/data': { health: String(hp), 'max health': '20' },
} });
const online = [{ id: 'p1', role: 'PLAYER' }, { id: 'p2', role: 'PLAYER' }];

test('exactly one of two or more player-owned initiative characters is alive', () => {
  assert.equal(evaluateLastStand([10, 0]), true);
  assert.equal(evaluateLastStand([10, 0, 0]), true);
  assert.equal(evaluateLastStand([0, 0]), false);
  assert.equal(evaluateLastStand([10, 2]), false);
});

test('a solo character and unknown health do not trigger', () => {
  assert.equal(evaluateLastStand([10]), false);
  assert.equal(evaluateLastStand([10, null]), false);
});

test('GM-owned and non-player-owned initiative items are excluded', () => {
  const items = [initiative('p1', 10), initiative('gm', 0), initiative('npc', 0)];
  assert.equal(evaluateItems(items, [...online, { id: 'gm', role: 'GM' }]), false);
  assert.equal(evaluateItems([initiative('p1', 10)], online), false);
});

test('only character-layer images with initiative metadata count', () => {
  const noInitiative = initiative('p2', 0);
  delete noInitiative.metadata['com.initiative-tracker/data'];
  const drawing = { ...initiative('p2', 0), type: 'SHAPE' };
  assert.equal(evaluateItems([initiative('p1', 10), noInitiative, drawing], online), false);
});
