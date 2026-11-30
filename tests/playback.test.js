import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBAT_KEY, PANEL_CHANNEL, STATUS_CHANNEL, settingsKey } from '../src/condition.js';
import { startRainLastStand } from '../src/main.js';

const combat = inCombat => ({ [COMBAT_KEY]: { inCombat } });
const person = (id, role) => ({ id, role, connectionId: id });
const token = (id, health) => ({ type: 'IMAGE', layer: 'CHARACTER', createdUserId: id, metadata: {
  'com.initiative-tracker/data': { ownerId: id },
  'com.obr-suite/bubbles/data': { health, 'max health': 10 },
} });

test('GM synchronizes start and stop with a player, including local mute and combat end', async () => {
  const gm = person('gm', 'GM');
  const player = person('p1', 'PLAYER');
  const other = person('p2', 'PLAYER');
  const members = [gm, player, other];
  const clients = [];
  let snapshot = [token('p1', 8), token('p2', 5), token('gm', 10)];
  let metadata = combat(false);
  const saved = new Map();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => saved.get(key) ?? null } });

  function client(member) {
    const signals = {};
    const subscribe = name => callback => {
      signals[name] = callback;
      return () => { delete signals[name]; };
    };
    const audio = {
      paused: true, currentTime: 0, starts: 0,
      async play() { this.paused = false; this.starts++; },
      pause() { this.paused = true; },
    };
    const obr = {
      room: { id: 'room' },
      onReady: subscribe('ready'),
      player: { getId: async () => member.id, getRole: async () => member.role, onChange: subscribe('role') },
      party: { getPlayers: async () => members.filter(p => p !== member), onChange: subscribe('party') },
      scene: {
        isReady: async () => true, onReadyChange: subscribe('scene'),
        getMetadata: async () => metadata, onMetadataChange: subscribe('metadata'),
        items: { getItems: async () => snapshot, onChange: subscribe('items') },
      },
      broadcast: {
        onMessage: (channel, callback) => subscribe(channel)(callback),
        async sendMessage(channel, data, { destination }) {
          for (const target of clients) {
            if ((destination === 'LOCAL') !== (target.member === member)) continue;
            target.signals[channel]?.({ data, connectionId: member.connectionId });
          }
        },
      },
    };
    const result = { member, signals, audio, stop: startRainLastStand(obr, audio) };
    clients.push(result);
    return result;
  }

  const host = client(gm);
  const listener = client(player);
  try {
    await Promise.all(clients.map(c => c.signals.ready()));
    await new Promise(resolve => setImmediate(resolve));
    listener.signals[STATUS_CHANNEL]({ data: { active: true }, connectionId: other.id });
    assert.equal(listener.audio.paused, true);
    metadata = combat(true);
    listener.signals.metadata(metadata);
    host.signals.metadata(metadata);
    assert.equal(listener.audio.paused, true);
    snapshot = [token('p1', 8), token('p2', 0), token('gm', 10)];
    host.signals.items(snapshot);
    assert.equal(host.audio.paused, false);
    assert.equal(listener.audio.paused, false);
    host.signals.items(snapshot);
    assert.equal(listener.audio.starts, 1);
    saved.set(settingsKey('room', player.id), JSON.stringify({ enabled: false, volume: 22 }));
    listener.signals[PANEL_CHANNEL]({ data: { request: 'settings' } });
    assert.equal(listener.audio.paused, true);
    assert.equal(listener.audio.volume, 0.22);
    assert.equal(host.audio.paused, false);
    saved.delete(settingsKey('room', player.id));
    listener.signals[PANEL_CHANNEL]({ data: { request: 'settings' } });
    listener.audio.currentTime = 12;
    host.signals.items([token('p1', 8), token('p2', 1)]);
    assert.equal(listener.audio.paused, true);
    assert.equal(listener.audio.currentTime, 0);
    host.signals.items(snapshot);
    assert.equal(listener.audio.paused, false);
    host.signals.metadata(combat(false));
    assert.equal(host.audio.paused, true);
    assert.equal(listener.audio.paused, true);
  } finally {
    for (const c of clients) c.stop();
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});
