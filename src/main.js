import {
  STATUS_CHANNEL, PANEL_CHANNEL, COMBAT_KEY, evaluateItems, evaluateAllDown, readRoomRules, readSettings, settingsKey,
} from './condition.js';

export function startRainLastStand(
  OBR,
  rainAudio = new Audio(new URL('./rain-theme.mp3', import.meta.url)),
  guanyuAudio = new Audio(new URL('./guanyu-song.mp3', import.meta.url)),
) {
  const audios = { rain: rainAudio, guanyu: guanyuAudio };
  for (const audio of Object.values(audios)) {
    audio.loop = true;
    audio.preload = 'none';
  }
  const removers = [];
  let key;
  let role;
  let gmId;
  let gmConnectionId;
  let sceneReady = false;
  let items = [];
  let party = [];
  let inCombat = false;
  let rules = { rainEnabled: true, guanyuEnabled: true, forceRain: false, forceGuanyu: false };
  let active = false;
  let activeTrack = 'rain';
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
    if (role === 'GM') {
      send(PANEL_CHANNEL, {
        kind: 'state', role, playback, track: activeTrack, waiting: inCombat && !active,
        ...rules,
      }, 'LOCAL');
    } else {
      send(PANEL_CHANNEL, { kind: 'state', role, playback, track: activeTrack }, 'LOCAL');
    }
  }

  function apply(next, track = activeTrack) {
    if (track !== activeTrack) playAttempt++;
    active = next;
    activeTrack = track;
    const settings = readSettings(key);
    for (const [name, audio] of Object.entries(audios)) {
      audio.volume = settings.volume / 100;
      if (!active || name !== activeTrack || !settings.enabled || audio.volume === 0) {
        if (!audio.paused) audio.pause();
        if (!active && audio.currentTime !== 0) audio.currentTime = 0;
      }
    }
    const audio = audios[activeTrack];
    if (!active || !settings.enabled || audio.volume === 0) {
      playAttempt++;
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

  function recompute(forcePublish = false) {
    if (role !== 'GM' || closed) return;
    const allDown = rules.guanyuEnabled && evaluateAllDown(items, gmId);
    const lastStand = rules.rainEnabled && evaluateItems(items, gmId);
    const track = rules.forceGuanyu || (!rules.forceRain && allDown) ? 'guanyu' : 'rain';
    const next = sceneReady && inCombat && (rules.forceRain || rules.forceGuanyu || allDown || lastStand);
    const state = next ? `${track}:active` : 'idle';
    if (forcePublish || lastPublished !== state) {
      lastPublished = state;
      apply(next, track);
      send(STATUS_CHANNEL, { active: next, track }, 'REMOTE');
    } else if (next !== active || track !== activeTrack || playback === 'blocked' || playback === 'error') apply(next, track);
  }

  function receive({ data, connectionId }) {
    if (role === 'GM' || typeof data?.active !== 'boolean' || !sceneReady || connectionId !== gmConnectionId) return;
    if (!data.active) {
      clearTimeout(expiration);
      sourceConnection = undefined;
      apply(false, data.track === 'guanyu' ? 'guanyu' : 'rain');
    } else if (inCombat) {
      sourceConnection = connectionId;
      clearTimeout(expiration);
      expiration = setTimeout(() => {
        if (sourceConnection === connectionId) {
          sourceConnection = undefined;
          apply(false);
        }
      }, 6500);
      const track = data.track === 'guanyu' ? 'guanyu' : 'rain';
      if (!active || activeTrack !== track || playback === 'blocked' || playback === 'error') apply(true, track);
    }
  }

  async function loadScene(ready) {
    const revision = ++generation;
    sceneReady = ready;
    inCombat = false;
    items = [];
    if (role !== 'GM') apply(false);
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
      const [id, playerRole, connectionId] = await Promise.all([
        OBR.player.getId(), OBR.player.getRole(), OBR.player.getConnectionId(),
      ]);
      if (closed) return;
      role = playerRole;
      party = await OBR.party.getPlayers();
      key = settingsKey(OBR.room.id, id);
      if (role === 'GM') {
        gmId = id;
        gmConnectionId = connectionId;
        rules = readRoomRules(`${key}/roomRules`);
      } else {
        gmConnectionId = party.find(member => member.role === 'GM')?.connectionId;
      }
      removers.push(
        OBR.broadcast.onMessage(STATUS_CHANNEL, receive),
        OBR.broadcast.onMessage(PANEL_CHANNEL, ({ data }) => {
          if (data?.request === 'settings') apply(active);
          if (data?.request === 'state') showStatus();
          if (role === 'GM' && data?.request === 'rules' && typeof data.value === 'string'
              && ['rainEnabled', 'guanyuEnabled', 'forceRain', 'forceGuanyu'].includes(data.value)
              && typeof data.enabled === 'boolean') {
            rules = { ...rules, [data.value]: data.enabled };
            if (data.value === 'forceRain' && data.enabled) rules.forceGuanyu = false;
            if (data.value === 'forceGuanyu' && data.enabled) rules.forceRain = false;
            try { localStorage.setItem(`${key}/roomRules`, JSON.stringify(rules)); } catch {}
            recompute(true);
            showStatus();
          }
        }),
        OBR.party.onChange(nextParty => {
          party = nextParty;
          if (role !== 'GM') gmConnectionId = party.find(member => member.role === 'GM')?.connectionId;
        }),
        OBR.player.onChange(player => {
          if (role === player.role) return;
          role = player.role;
          if (role === 'GM') {
            void Promise.all([OBR.player.getId(), OBR.player.getConnectionId()]).then(([nextId, nextConnectionId]) => {
              gmId = nextId;
              gmConnectionId = nextConnectionId;
              rules = readRoomRules(`${settingsKey(OBR.room.id, nextId)}/roomRules`);
              recompute(true);
            });
          } else {
            gmId = undefined;
            gmConnectionId = party.find(member => member.role === 'GM')?.connectionId;
            apply(false);
          }
          recompute(true);
          showStatus();
        }),
        OBR.scene.onReadyChange(ready => { void loadScene(ready); }),
        OBR.scene.onMetadataChange(metadata => {
          if (!sceneReady) return;
          combatRevision++;
          inCombat = metadata[COMBAT_KEY]?.inCombat === true;
          if (!inCombat) {
            clearTimeout(expiration);
            sourceConnection = undefined;
            if (role !== 'GM') apply(false);
          }
          recompute();
          showStatus();
        }),
        OBR.scene.items.onChange(next => {
          if (!sceneReady) return;
          itemsRevision++;
          items = next;
          recompute();
          showStatus();
        }),
      );
      const revision = generation;
      const ready = await OBR.scene.isReady();
      if (closed) return;
      if (revision === generation) void loadScene(ready);
      heartbeat = setInterval(() => {
        if (role === 'GM' && active) recompute(true);
      }, 2000);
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
    for (const audio of Object.values(audios)) audio.pause();
  };
}
