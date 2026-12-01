export const EXTENSION_ID = 'com.codex.rain-last-stand';
export const STATUS_CHANNEL = `${EXTENSION_ID}/status`;
export const PANEL_CHANNEL = `${EXTENSION_ID}/panel`;
export const COMBAT_KEY = 'com.initiative-tracker/combat';
const INITIATIVE_KEY = 'com.initiative-tracker/data';
const SUITE_HP_KEY = 'com.obr-suite/bubbles/data';
const LEGACY_HP_KEY = 'com.owlbear-rodeo-bubbles-extension/metadata';

export function settingsKey(roomId, playerId) {
  return `${EXTENSION_ID}/${roomId}/${playerId}`;
}

export function readSettings(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key)) ?? {};
    return {
      enabled: value.enabled !== false,
      volume: Number.isFinite(value.volume) ? Math.max(0, Math.min(100, value.volume)) : 50,
    };
  } catch {
    return { enabled: true, volume: 50 };
  }
}

export function readRoomRules(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key)) ?? {};
    return {
      rainEnabled: value.rainEnabled !== false,
      guanyuEnabled: value.guanyuEnabled !== false,
      forceRain: value.forceRain === true,
      forceGuanyu: value.forceGuanyu === true && value.forceRain !== true,
    };
  } catch {
    return { rainEnabled: true, guanyuEnabled: true, forceRain: false, forceGuanyu: false };
  }
}

function healthOf(item) {
  const bubbles = item.metadata[SUITE_HP_KEY] ?? item.metadata[LEGACY_HP_KEY];
  const rawHealth = bubbles?.health;
  const rawMaximum = bubbles?.['max health'];
  if ((typeof rawHealth !== 'number' && (typeof rawHealth !== 'string' || !rawHealth.trim()))
      || (typeof rawMaximum !== 'number' && (typeof rawMaximum !== 'string' || !rawMaximum.trim()))) return null;
  const health = Number(rawHealth);
  const maximum = Number(rawMaximum);
  if (!Number.isFinite(health) || !Number.isFinite(maximum) || maximum <= 0) return null;
  return { hp: Math.max(0, Math.min(maximum, health)), maxHp: maximum };
}

export function evaluateLastStand(characters) {
  if (!Array.isArray(characters) || characters.length === 0
      || characters.some(character => !character || !Number.isFinite(character.hp) || !Number.isFinite(character.maxHp) || character.maxHp <= 0)) return false;
  if (characters.length === 1) return characters[0].hp < characters[0].maxHp / 2;
  return characters.filter(character => character.hp > 0).length === 1;
}

export function evaluateItems(items, gmId) {
  if (typeof gmId !== 'string' || !gmId) return false;
  const characters = items.filter(item => {
    const entry = item.metadata?.[INITIATIVE_KEY];
    const ownerId = item.createdUserId || entry?.ownerId;
    return item.type === 'IMAGE' && item.layer === 'CHARACTER' && entry && typeof entry === 'object'
      && typeof ownerId === 'string' && ownerId !== gmId;
  });
  return evaluateLastStand(characters.map(healthOf));
}

export function evaluateAllDown(items, gmId) {
  if (typeof gmId !== 'string' || !gmId) return false;
  const characters = items.filter(item => {
    const entry = item.metadata?.[INITIATIVE_KEY];
    const ownerId = item.createdUserId || entry?.ownerId;
    return item.type === 'IMAGE' && item.layer === 'CHARACTER' && entry && typeof entry === 'object'
      && typeof ownerId === 'string' && ownerId !== gmId;
  });
  if (characters.length === 0) return false;
  return characters.map(healthOf).every(value => value?.hp === 0);
}
