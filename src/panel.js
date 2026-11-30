import OBR from '@owlbear-rodeo/sdk';
import { checkFullSuite } from './full-suite.js';
import { PANEL_CHANNEL, readSettings, settingsKey } from './condition.js';

const enabled = document.querySelector('#enabled');
const volume = document.querySelector('#volume');
const volumeValue = document.querySelector('#volumeValue');
const status = document.querySelector('#status');
const labels = {
  idle: '等待独自奋战状态',
  playing: '正在播放《雨爱》',
  muted: '已触发，本机静音',
  blocked: '浏览器拦截了自动播放，请在房间中允许声音。',
  error: '音频播放失败，请检查音频文件是否可访问。',
};

OBR.onReady(async () => {
  try {
    const [playerId, connectionId] = await Promise.all([OBR.player.getId(), OBR.player.getConnectionId()]);
    status.textContent = '正在检查 Full Suite…';
    if (!(await checkFullSuite(OBR.broadcast, connectionId))) {
      status.textContent = '请先安装 Full Suite 扩展';
      document.querySelector('#suite-help').hidden = false;
      return;
    }
    const key = settingsKey(OBR.room.id, playerId);
    const settings = readSettings(key);
    enabled.checked = settings.enabled;
    volume.value = settings.volume;
    volumeValue.value = `${volume.value}%`;
    enabled.disabled = false;
    volume.disabled = false;

    const notify = request => OBR.broadcast.sendMessage(PANEL_CHANNEL, { request }, { destination: 'LOCAL' });
    function save() {
      volumeValue.value = `${volume.value}%`;
      localStorage.setItem(key, JSON.stringify({ enabled: enabled.checked, volume: Number(volume.value) }));
      void notify('settings').catch(() => { status.textContent = '无法同步本机播放设置'; });
    }
    enabled.addEventListener('change', save);
    volume.addEventListener('input', save);
    OBR.broadcast.onMessage(PANEL_CHANNEL, ({ data }) => {
      if (!Object.hasOwn(labels, data?.playback)) return;
      status.textContent = labels[data.playback];
      status.dataset.active = String(data.playback === 'playing');
    });
    await notify('status');
  } catch {
    status.textContent = '无法读取房间设置';
  }
});
