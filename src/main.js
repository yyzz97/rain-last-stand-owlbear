import {
  STATUS_CHANNEL, PANEL_CHANNEL, COMBAT_KEY, evaluateItems, readSettings, settingsKey,
} from './condition.js';

export function startRainLastStand(OBR, audio = new Audio(new URL('./雨爱.mp3', import.meta.url))) {
  audio.loop = true;
  audio.preload = 'none';
  const removers = [];
  let key;
  let role;
  let sceneReady = false;
  let items = [];
  let party = [];
  let inCombat = false;
  let active = false;
  let playback = 'idle';
  let closed = false;
  let generation = 0;
  let itemsRevision = 0;
  let combatRevision = 0;
  let heartbeat;
  let expiration;
  let sourceConnection;
  let playAttempt = 0;
  let lastPublished;

  function send(channel, payload, destination) {
    void OBR.broadcast.sendMessage(channel, payload, { destination }).catch(error => {
      console.warn('[rain-last-stand] 消息同步失败', error);
    });
  }

  function showStatus() {
    send(PANEL_CHANNEL, { playback }, 'LOCAL');
  }

  function apply(next) {
    active = next;
    const settings = readSettings(key);
    audio.volume = settings.volume / 100;
    if (!active || !settings.enabled || audio.volume === 0) {
      playAttempt++;
      if (!audio.paused) audio.pause();
      if (!active && audio.currentTime !== 0) audio.currentTime = 0;
      playback = active ? 'muted' : 'idle';
    } else if (audio.paused) {
      const attempt = ++playAttempt;
      void audio.play().then(() => {
        if (closed || attempt !== playAttempt) return;
        playback = 'playing';
        showStatus();
      }).catch(error => {
        if (closed || attempt !== playAttempt) return;
        playback = error.name === 'NotAllowedError' ? 'blocked' : 'error';
        showStatus();
      });
    }
    showStatus();
  }

  function clearRemote() {
    clearTimeout(expiration);
    sourceConnection = undefined;
    apply(false);
  }

  function recompute(force = false) {
    if (role !== 'GM' || closed) return;
    const next = sceneReady && inCombat && evaluateItems(items, party);
    if (next !== active || playback === 'blocked' || playback === 'error') apply(next);
    if (force || lastPublished !== next) {
      lastPublished = next;
      send(STATUS_CHANNEL, { active: next }, 'REMOTE');
    }
  }

  function receive({ data, connectionId }) {
    if (role === 'GM' || typeof data?.active !== 'boolean' || !sceneReady) return;
    if (!party.some(member => member.connectionId === connectionId && member.role === 'GM')) return;
    if (!data.active) {
      clearRemote();
    } else if (inCombat) {
      sourceConnection = connectionId;
      clearTimeout(expiration);
      expiration = setTimeout(clearRemote, 6500);
      if (!active || playback === 'blocked' || playback === 'error') apply(true);
    }
  }

  async function loadScene(ready) {
    const revision = ++generation;
    sceneReady = ready;
    inCombat = false;
    items = [];
    clearRemote();
    recompute();
    if (!ready) return;
    const itemsAtLoad = itemsRevision;
    const combatAtLoad = combatRevision;
    try {
      const [sceneItems, metadata] = await Promise.all([OBR.scene.items.getItems(), OBR.scene.getMetadata()]);
      if (closed || revision !== generation) return;
      if (itemsAtLoad === itemsRevision) items = sceneItems;
      if (combatAtLoad === combatRevision) inCombat = metadata[COMBAT_KEY]?.inCombat === true;
      recompute(true);
    } catch (error) {
      console.warn('[rain-last-stand] 场景初始化失败', error);
    }
  }

  OBR.onReady(async () => {
    try {
      const [id, playerRole, members] = await Promise.all([
        OBR.player.getId(), OBR.player.getRole(), OBR.party.getPlayers(),
      ]);
      if (closed) return;
      key = settingsKey(OBR.room.id, id);
      role = playerRole;
      party = members;
      removers.push(
        OBR.broadcast.onMessage(STATUS_CHANNEL, receive),
        OBR.broadcast.onMessage(PANEL_CHANNEL, ({ data }) => {
          if (data?.request === 'settings') apply(active);
          if (data?.request === 'status') showStatus();
        }),
        OBR.party.onChange(next => {
          party = next;
          if (sourceConnection && !party.some(member => member.connectionId === sourceConnection && member.role === 'GM')) clearRemote();
          recompute(true);
        }),
        OBR.player.onChange(player => {
          if (role === player.role) return;
          role = player.role;
          clearRemote();
          recompute(true);
        }),
        OBR.scene.onReadyChange(ready => { void loadScene(ready); }),
        OBR.scene.onMetadataChange(metadata => {
          if (!sceneReady) return;
          combatRevision++;
          inCombat = metadata[COMBAT_KEY]?.inCombat === true;
          if (!inCombat) clearRemote();
          recompute();
        }),
        OBR.scene.items.onChange(next => {
          if (!sceneReady) return;
          itemsRevision++;
          items = next;
          recompute();
        }),
      );
      const revision = generation;
      const ready = await OBR.scene.isReady();
      if (closed) return;
      if (revision === generation) void loadScene(ready);
      heartbeat = setInterval(() => { if (active || lastPublished === true) recompute(true); }, 2000);
      showStatus();
    } catch (error) {
      console.error('[rain-last-stand] 初始化失败', error);
    }
  });

  return () => {
    closed = true;
    clearInterval(heartbeat);
    clearTimeout(expiration);
    for (const remove of removers) remove();
    audio.pause();
  };
}
