import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAllDown, evaluateItems, evaluateLastStand, readRoomRules } from '../src/condition.js';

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

test('party wipe requires every non-GM initiative character to have known zero HP', () => {
  assert.equal(evaluateAllDown([character('p1', 0), character('p2', 0), character('gm', 12)], 'gm'), true);
  assert.equal(evaluateAllDown([character('p1', 0), character('p2', 1)], 'gm'), false);
  assert.equal(evaluateAllDown([character('p1', 0), character('p2', null)], 'gm'), false);
  assert.equal(evaluateAllDown([character('gm', 0)], 'gm'), false);
  assert.equal(evaluateAllDown([], 'gm'), false);
});

test('force playback rules load mutually exclusive', () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '{"forceRain":true,"forceGuanyu":true}' } });
  try { assert.deepEqual(readRoomRules('room'), { rainEnabled: true, guanyuEnabled: true, forceRain: true, forceGuanyu: false }); }
  finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});
