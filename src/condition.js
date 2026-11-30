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

function healthOf(item) {
  const metadata = item.metadata;
  const bubbles = metadata[SUITE_HP_KEY] ?? metadata[LEGACY_HP_KEY];
  const rawHealth = bubbles?.health;
  if (typeof rawHealth !== 'number' && (typeof rawHealth !== 'string' || !rawHealth.trim())) return null;
  const health = Number(rawHealth);
  const maximum = Number(bubbles['max health']);
  if (!Number.isFinite(health) || !Number.isFinite(maximum) || maximum <= 0) return null;
  return Math.max(0, Math.min(maximum, health));
}

export function evaluateLastStand(healthValues) {
  return healthValues.length >= 2 && healthValues.every(hp => Number.isFinite(hp) && hp >= 0)
    && healthValues.filter(hp => hp > 0).length === 1;
}

export function evaluateItems(items, onlinePlayers) {
  const playerIds = new Set(onlinePlayers.filter(player => player.role === 'PLAYER').map(player => player.id));
  const characters = items.filter(item => {
    const entry = item.metadata?.[INITIATIVE_KEY];
    return item.type === 'IMAGE' && item.layer === 'CHARACTER' && entry && typeof entry === 'object'
      && playerIds.has(item.createdUserId || entry.ownerId);
  });
  return evaluateLastStand(characters.map(healthOf));
}
