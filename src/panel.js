import OBR from '@owlbear-rodeo/sdk';
import { checkFullSuite } from './full-suite.js';
import { PANEL_CHANNEL } from './condition.js';
import { readSettings, settingsKey } from './condition.js';

const enabled = document.querySelector('#enabled');
const volume = document.querySelector('#volume');
const volumeValue = document.querySelector('#volumeValue');
const status = document.querySelector('#status');
const gmOptions = document.querySelector('#gm-options');
const forceRain = document.querySelector('#force-rain');
const forceGuanyu = document.querySelector('#force-guanyu');
const rainEnabled = document.querySelector('#rain-enabled');
const guanyuEnabled = document.querySelector('#guanyu-enabled');
const suiteRefresh = document.querySelector('#suite-refresh');
const labels = {
  idle: '房主控制播放状态',
  playing: '正在播放《雨爱》',
  'rain:active': '正在播放《雨爱》',
  'guanyu:active': '正在播放《关羽之歌》',
  muted: '已触发，本机静音',
  blocked: '浏览器拦截了自动播放，请在房间中允许声音。',
  error: '音频播放失败，请检查音频文件是否可访问。',
};
let isGM = false;
let initialized = false;
let checking = 0;

OBR.onReady(async () => {
  try {
    const [playerId, connectionId] = await Promise.all([OBR.player.getId(), OBR.player.getConnectionId()]);
    const key = settingsKey(OBR.room.id, playerId);
    const notify = (request, extra = {}) => OBR.broadcast.sendMessage(PANEL_CHANNEL, { request, ...extra }, { destination: 'LOCAL' });

    function initializeControls() {
      if (initialized) return;
      initialized = true;
      const settings = readSettings(key);
      enabled.checked = settings.enabled;
      volume.value = settings.volume;
      volumeValue.value = `${volume.value}%`;
      enabled.disabled = false;
      volume.disabled = false;

      function save() {
        volumeValue.value = `${volume.value}%`;
        localStorage.setItem(key, JSON.stringify({ enabled: enabled.checked, volume: Number(volume.value) }));
        void notify('settings').catch(() => { status.textContent = '无法同步本机播放设置'; });
      }
      enabled.addEventListener('change', save);
      volume.addEventListener('input', save);
      for (const [input, value] of [
        [rainEnabled, 'rainEnabled'], [guanyuEnabled, 'guanyuEnabled'],
        [forceRain, 'forceRain'], [forceGuanyu, 'forceGuanyu'],
      ]) input.addEventListener('change', () => {
        void notify('rules', { value, enabled: input.checked }).catch(() => {
          status.textContent = '无法更新强制播放状态';
        });
      });
      OBR.broadcast.onMessage(PANEL_CHANNEL, ({ data }) => {
        if (data?.kind !== 'state') return;
        isGM = data.role === 'GM';
        gmOptions.hidden = !isGM;
        if (isGM) {
          rainEnabled.checked = data.rainEnabled !== false;
          guanyuEnabled.checked = data.guanyuEnabled !== false;
          forceRain.checked = data.forceRain === true;
          forceGuanyu.checked = data.forceGuanyu === true;
          if (data.waiting) status.textContent = '等待独自奋战状态';
          else status.textContent = labels[data.playback === 'playing' ? `${data.track}:active` : data.playback] ?? labels.idle;
        } else {
          forceRain.checked = false;
          forceGuanyu.checked = false;
          status.textContent = labels[data.playback === 'playing' ? `${data.track}:active` : data.playback] ?? labels.idle;
        }
        status.dataset.active = String(data.playback === 'playing');
      });
      void notify('state');
    }

    async function refreshFullSuite() {
      const attempt = ++checking;
      suiteRefresh.disabled = true;
      try {
        if (!(await OBR.scene.isReady())) {
          status.textContent = '请先安装 Full Suite 扩展并进入场景';
          suiteRefresh.hidden = false;
          return;
        }
        status.textContent = '正在检查 Full Suite…';
        if (!(await checkFullSuite(OBR.broadcast, connectionId))) {
          if (attempt !== checking) return;
          status.textContent = '请先安装 Full Suite 扩展并进入场景';
          suiteRefresh.hidden = false;
          return;
        }
        if (attempt !== checking) return;
        suiteRefresh.hidden = true;
        initializeControls();
      } finally {
        if (attempt === checking) suiteRefresh.disabled = false;
      }
    }

    suiteRefresh.addEventListener('click', () => { void refreshFullSuite(); });
    OBR.scene.onReadyChange(ready => {
      if (ready) void refreshFullSuite();
      else if (!initialized) {
        checking++;
        status.textContent = '请先安装 Full Suite 扩展并进入场景';
        suiteRefresh.hidden = false;
        suiteRefresh.disabled = false;
      }
    });
    await refreshFullSuite();
  } catch {
    status.textContent = '无法读取房间设置';
    suiteRefresh.hidden = false;
    suiteRefresh.disabled = false;
  }
});
