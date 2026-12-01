import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBAT_KEY, PANEL_CHANNEL, STATUS_CHANNEL, settingsKey } from '../src/condition.js';
import { startRainLastStand } from '../src/main.js';

const combat = inCombat => ({ [COMBAT_KEY]: { inCombat } });
const person = (id, role) => ({ id, role, connectionId: id });
const token = (id, health, maxHealth = 10) => ({ type: 'IMAGE', layer: 'CHARACTER', createdUserId: id, metadata: {
  'com.initiative-tracker/data': { ownerId: id },
  'com.obr-suite/bubbles/data': { health, 'max health': maxHealth },
} });

test('GM uses offline initiative owners, local mute, and ends playback when combat ends', async () => {
  const gm = person('gm', 'GM');
  const player = person('p1', 'PLAYER');
  const members = [gm, player];
  const clients = [];
  const panelStates = [];
  let snapshot = [token('offline-1', 8), token('offline-2', 5), token('gm', 10)];
  let metadata = combat(false);
  const saved = new Map();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem(key) { return saved.get(key) ?? null; }, setItem(key, value) { saved.set(key, value); } } });

  function client(member) {
    const signals = {};
    const subscribe = name => callback => {
      signals[name] = callback;
      return () => { delete signals[name]; };
    };
    const makeAudio = () => ({
      paused: true, currentTime: 0, starts: 0,
      async play() { this.paused = false; this.starts++; },
      pause() { this.paused = true; },
    });
    const audio = makeAudio();
    const guanyuAudio = makeAudio();
    const obr = {
      room: { id: 'room' },
      onReady: subscribe('ready'),
      party: { getPlayers: async () => members.filter(p => p !== member), onChange: subscribe('party') },
      player: {
        getId: async () => member.id,
        getRole: async () => member.role,
        getConnectionId: async () => member.connectionId,
        onChange: subscribe('role'),
      },
      scene: {
        isReady: async () => true, onReadyChange: subscribe('scene'),
        getMetadata: async () => metadata, onMetadataChange: subscribe('metadata'),
        items: { getItems: async () => snapshot, onChange: subscribe('items') },
      },
      broadcast: {
        onMessage: (channel, callback) => subscribe(channel)(callback),
        async sendMessage(channel, data, { destination }) {
          if (channel === PANEL_CHANNEL && destination === 'LOCAL' && member.role === 'GM') panelStates.push(data);
          for (const target of clients) {
            const deliver = destination === 'LOCAL' ? target.member === member : target.member !== member;
            if (deliver) target.signals[channel]?.({ data, connectionId: member.connectionId });
          }
        },
      },
    };
    const result = { member, signals, audio, guanyuAudio, stop: startRainLastStand(obr, audio, guanyuAudio) };
    clients.push(result);
    return result;
  }

  const host = client(gm);
  const listener = client(player);
  try {
    await Promise.all(clients.map(c => c.signals.ready()));
    await new Promise(resolve => setTimeout(resolve, 0));
    metadata = combat(true);
    host.signals.metadata(metadata);
    listener.signals.metadata(metadata);
    assert.equal(host.audio.paused, true, 'multiple healthy offline-owned characters do not trigger');
    snapshot = [token('offline-1', 8), token('offline-2', 0), token('gm', 0)];
    host.signals.items(snapshot);
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(host.audio.paused, false);
    assert.equal(listener.audio.paused, false);

    saved.set(settingsKey('room', player.id), JSON.stringify({ enabled: false, volume: 22 }));
    listener.signals[PANEL_CHANNEL]({ data: { request: 'settings' } });
    assert.equal(listener.audio.paused, true);
    assert.equal(listener.audio.volume, 0.22);
    assert.equal(host.audio.paused, false);
    saved.delete(settingsKey('room', player.id));
    listener.signals[PANEL_CHANNEL]({ data: { request: 'settings' } });

    metadata = combat(false);
    host.signals.metadata(metadata);
    listener.signals.metadata(metadata);
    assert.equal(host.audio.paused, true);
    assert.equal(listener.audio.paused, true);

    metadata = combat(true);
    host.signals.metadata(metadata);
    listener.signals.metadata(metadata);
    snapshot = [token('solo-offline', 10), token('gm', 0)];
    host.signals.items(snapshot);
    assert.equal(host.audio.paused, true, 'healthy solo character does not trigger');
    host.signals[PANEL_CHANNEL]({ data: { request: 'rules', value: 'forceRain', enabled: true } });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(host.audio.paused, false, 'GM force bypasses HP/roster rule during combat');
    assert.equal(listener.audio.paused, false);
    assert.equal(panelStates.at(-1).role, 'GM');
    assert.equal(panelStates.at(-1).waiting, false);

    host.signals[PANEL_CHANNEL]({ data: { request: 'rules', value: 'forceRain', enabled: false } });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(host.audio.paused, true, 'turning force off restores normal rule');
    assert.equal(listener.audio.paused, true);

    host.signals[PANEL_CHANNEL]({ data: { request: 'rules', value: 'forceRain', enabled: true } });
    await new Promise(resolve => setTimeout(resolve, 0));
    metadata = combat(false);
    host.signals.metadata(metadata);
    listener.signals.metadata(metadata);
    assert.equal(host.audio.paused, true, 'force never bypasses combat phase');
    assert.equal(listener.audio.paused, true);

    metadata = combat(true);
    host.signals.metadata(metadata);
    listener.signals.metadata(metadata);
    host.signals[PANEL_CHANNEL]({ data: { request: 'rules', value: 'forceRain', enabled: false } });
    await new Promise(resolve => setTimeout(resolve, 0));
    snapshot = [token('down-1', 0), token('down-2', 0), token('gm', 10)];
    host.signals.items(snapshot);
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(host.audio.paused, true);
    assert.equal(host.guanyuAudio.paused, false, 'all zero-HP player characters select Guanyu song');
    assert.equal(listener.audio.paused, true);
    assert.equal(listener.guanyuAudio.paused, false);

    host.signals[PANEL_CHANNEL]({ data: { request: 'rules', value: 'forceRain', enabled: true } });
    host.signals[PANEL_CHANNEL]({ data: { request: 'rules', value: 'forceGuanyu', enabled: true } });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(panelStates.at(-1).forceRain, false);
    assert.equal(panelStates.at(-1).forceGuanyu, true, 'force controls exclude each other');
    assert.equal(host.audio.paused, true);
    assert.equal(host.guanyuAudio.paused, false);
  } finally {
    for (const c of clients) c.stop();
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});

test('player panel status never exposes the GM-only waiting state', async () => {
  let panelListener;
  const audio = { loop: false, preload: '', paused: true, currentTime: 0, volume: 1, pause() {}, play: async () => {}, };
  const noop = () => () => {};
  const OBR = {
    room: { id: 'room' },
    onReady: callback => { void callback(); },
    party: { getPlayers: async () => [], onChange: noop },
    player: { getId: async () => 'player', getRole: async () => 'PLAYER', getConnectionId: async () => 'player', onChange: noop },
    broadcast: {
      onMessage(channel, callback) { if (channel === PANEL_CHANNEL) panelListener = callback; return () => {}; },
      async sendMessage(channel, data, options) {
        if (channel === PANEL_CHANNEL && options.destination === 'LOCAL') assert.equal(data.waiting, undefined);
      },
    },
    scene: { isReady: async () => false, onReadyChange: noop, onMetadataChange: noop, items: { onChange: noop } },
  };
  const guanyuAudio = { loop: false, preload: '', paused: true, currentTime: 0, volume: 1, pause() {}, play: async () => {}, };
  const stop = startRainLastStand(OBR, audio, guanyuAudio);
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    panelListener({ data: { request: 'state' } });
    await new Promise(resolve => setTimeout(resolve, 0));
  } finally { stop(); }
});
