import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateItems, evaluateLastStand } from '../src/condition.js';

const character = (owner, hp, maxHp = 20) => ({ type: 'IMAGE', layer: 'CHARACTER', createdUserId: owner, metadata: {
  'com.initiative-tracker/data': { ownerId: owner },
  'com.obr-suite/bubbles/data': { health: hp, 'max health': maxHp },
} });

test('one player character triggers strictly below half HP', () => {
  assert.equal(evaluateLastStand([{ hp: 9, maxHp: 20 }]), true);
  assert.equal(evaluateLastStand([{ hp: 10, maxHp: 20 }]), false);
  assert.equal(evaluateLastStand([{ hp: 0, maxHp: 20 }]), true);
  assert.equal(evaluateLastStand([{ hp: 10, maxHp: 0 }]), false);
});

test('two or more player characters trigger only with exactly one alive', () => {
  assert.equal(evaluateLastStand([{ hp: 10, maxHp: 20 }, { hp: 0, maxHp: 10 }]), true);
  assert.equal(evaluateLastStand([{ hp: 10, maxHp: 20 }, { hp: 1, maxHp: 10 }, { hp: 0, maxHp: 10 }]), false);
  assert.equal(evaluateLastStand([{ hp: 0, maxHp: 10 }, { hp: 0, maxHp: 10 }]), false);
  assert.equal(evaluateLastStand([{ hp: 10, maxHp: 20 }, { hp: null, maxHp: 10 }]), false);
});

test('offline owners count while GM-owned initiative characters are excluded', () => {
  const entries = [character('offline-player', 15), character('also-offline', 0), character('gm', 0)];
  assert.equal(evaluateItems(entries, 'gm'), true);
  assert.equal(evaluateItems([character('offline-player', 9), character('gm', 1)], 'gm'), true);
  assert.equal(evaluateItems([character('gm', 9)], 'gm'), false);
});

test('only character-layer images with initiative metadata count', () => {
  const noInitiative = character('offline-player', 0);
  delete noInitiative.metadata['com.initiative-tracker/data'];
  const drawing = { ...character('other-player', 0), type: 'SHAPE' };
  assert.equal(evaluateItems([character('p1', 15), noInitiative, drawing], 'gm'), false);
});
