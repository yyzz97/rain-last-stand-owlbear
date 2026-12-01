import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const manifest = JSON.parse(await readFile(new URL('../public/manifest.json', import.meta.url), 'utf8'));
const panel = await readFile(new URL('../panel.html', import.meta.url), 'utf8');
test('extension uses only the top-left management action and requests autoplay', () => {
  assert.equal(manifest.action.popover, '/panel.html');
  assert.equal('tool' in manifest, false);
  assert.ok(manifest.permissions.some(p => p.name === 'autoplay'));
  assert.match(manifest.description, /先决条件：Full Suite/);
  assert.equal(manifest.version, '0.1.4');
  assert.equal(manifest.action.height, 390);
  assert.match(panel, /已安装 Full Suite？点击刷新/);
  assert.doesNotMatch(panel, /已安装时，请在当前房间启用/);
});
